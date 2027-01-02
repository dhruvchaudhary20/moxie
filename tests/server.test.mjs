import test from "node:test";
import assert from "node:assert/strict";
import { createApi } from "../server/app.mjs";

const ADMIN_USERNAME = "owner_admin";
const ADMIN_EMAIL = "admin@moxie.test";
process.env.OWNER_ADMIN_EMAIL = ADMIN_EMAIL;
const ADMIN_PASS = "AdminPass!2027";
const SAMPLE_DOC = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

async function fixture(t) {
  let time = Date.now();
  const receivedSpotify = [];
  const { server } = createApi({
    clock: () => time,
    spotify: async (mood, queryIndex) => {
      receivedSpotify.push({ mood, queryIndex });
      return {
        source: "suggestions",
        queryIndex,
        tracks: [],
        reason: "not_configured",
      };
    },
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (
    path,
    token,
    body,
    method = body === undefined ? "GET" : "POST",
  ) => {
    const response = await fetch(base + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, data: await response.json(), base };
  };
  let counter = 0;
  const register = async (name, extra = {}) => {
    counter++;
    const email = extra.email === null ? undefined : (extra.email ?? `user${counter}@moxie.test`);
    const password = extra.password ?? "SafePass!123";
    const result = await call("/api/auth/register", null, {
      ...(email ? { email } : {}),
      ...(extra.phone ? { phone: extra.phone } : {}),
      password,
      name,
      fullName: extra.fullName ?? name,
      role: extra.role ?? "student",
      specialty: extra.specialty,
      bio: extra.bio,
      licenseNumber: extra.licenseNumber,
      docName: extra.docName,
      docMime: extra.docMime,
      docData: extra.docData,
      dob: extra.dob,
      gender: extra.gender,
      consent: true,
    });
    assert.equal(result.status, 201, JSON.stringify(result.data));
    return { ...result.data, email, password };
  };
  const adminLogin = async () => {
    const boot = await call("/api/admin/login", null, {
      username: "ADMIN_USER",
      password: "ADMIN_PASS",
    });
    assert.equal(boot.status, 200);
    assert.equal(boot.data.admin.mustCreateAdmin, true);
    // Blocked from dashboard until real admin replaces bootstrap
    assert.equal((await call("/api/admin/overview", boot.data.token)).status, 403);
    const setup = await call("/api/admin/setup-first", boot.data.token, {
      username: ADMIN_USERNAME,
      email: ADMIN_EMAIL,
      phone: "+919999999999",
      password: ADMIN_PASS,
    });
    assert.equal(setup.status, 201, JSON.stringify(setup.data));
    // Bootstrap ADMIN_USER is now retired permanently
    assert.equal(
      (await call("/api/admin/login", null, { username: "ADMIN_USER", password: "ADMIN_PASS" })).status,
      401,
    );
    return boot.data.token;
  };
  const approveGuide = async (adminToken, userId) => {
    const r = await call(
      `/api/admin/guides/${userId}/review`,
      adminToken,
      {
        decision: "verified",
        confirmPhrase: "CONFIRM",
        adminUsername: ADMIN_USERNAME,
        adminPassword: ADMIN_PASS,
      },
    );
    assert.equal(r.status, 200, JSON.stringify(r.data));
  };
  return {
    call,
    register,
    adminLogin,
    approveGuide,
    receivedSpotify,
    base,
    advance: (ms) => {
      time += ms;
    },
  };
}

test("strong password policy, email/phone uniqueness, OTP verify & forgot password", async (t) => {
  const { call, register } = await fixture(t);
  assert.equal((await call("/api/health")).data.app, "moxie");

  // Weak passwords rejected
  for (const weak of ["lowercase1!", "UPPERCASE1!", "NoNumber!!", "NoSymbol123", "Sh!1"]) {
    const r = await call("/api/auth/register", null, {
      email: "weak@moxie.test",
      password: weak,
      name: "Weak",
      role: "student",
      consent: true,
    });
    assert.equal(r.status, 400, `Expected 400 for ${weak}`);
  }

  // Phone-only signup works and enforces uniqueness
  const phoneUser = await register("Phone User", {
    email: null,
    phone: "+919876543210",
    dob: "2002-05-10",
    gender: "male",
  });
  assert.equal(phoneUser.user.email, null);
  assert.equal(phoneUser.user.phone, "+919876543210");
  assert.ok(phoneUser.user.age >= 20);

  // Duplicate phone rejected
  const dupPhone = await call("/api/auth/register", null, {
    phone: "+919876543210",
    password: "SafePass!123",
    name: "Dup",
    role: "general",
    consent: true,
  });
  assert.equal(dupPhone.status, 409);

  // Login via phone identifier works
  const phoneLogin = await call("/api/auth/login", null, {
    identifier: "+919876543210",
    password: phoneUser.password,
  });
  assert.equal(phoneLogin.status, 200);

  // Email verification OTP flow
  const emUser = await register("Maya", { email: "maya@moxie.test" });
  const dupEmail = await call("/api/auth/register", null, {
    email: "  MAYA@moxie.test  ",
    password: "SafePass!123",
    name: "Dup",
    role: "student",
    consent: true,
  });
  assert.equal(dupEmail.status, 409);

  const sentVerify = await call("/api/me/verify/send", emUser.token, { channel: "email" });
  assert.equal(sentVerify.status, 200);
  assert.ok(sentVerify.data.devCode);
  const confirmed = await call("/api/me/verify/confirm", emUser.token, {
    channel: "email",
    code: sentVerify.data.devCode,
  });
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.data.emailVerified, true);

  // Forgot & Reset Password OTP flow
  const forgot = await call("/api/auth/forgot-password", null, {
    identifier: "maya@moxie.test",
  });
  assert.ok(forgot.data.devCode);
  const reset = await call("/api/auth/reset-password", null, {
    identifier: "maya@moxie.test",
    code: forgot.data.devCode,
    newPassword: "NewStrong!Password9",
  });
  assert.equal(reset.status, 200);
  // Old session revoked
  assert.equal((await call("/api/me", emUser.token)).status, 401);
  // New password works
  assert.equal(
    (await call("/api/auth/login", null, {
      identifier: "maya@moxie.test",
      password: "NewStrong!Password9",
    })).status,
    200,
  );
});

test("guide credential pending -> admin double-confirm approval -> rich media & smart FAQ search", async (t) => {
  const { call, register, adminLogin, approveGuide } = await fixture(t);
  const student = await register("Sam", { role: "student" });

  // Specialist without license/doc rejected
  assert.equal(
    (await call("/api/auth/register", null, {
      email: "badguide@moxie.test",
      password: "SafePass!123",
      name: "No Doc",
      role: "specialist",
      specialty: "Therapist",
      consent: true,
    })).status,
    400,
  );

  // Valid Specialist starts PENDING and CANNOT create Circles yet
  const guide = await register("Dr. Lin", {
    role: "specialist",
    specialty: "Clinical Psychologist",
    licenseNumber: "RCI-A12345",
    docName: "license.png",
    docMime: "image/png",
    docData: SAMPLE_DOC,
  });
  assert.equal(guide.user.verificationStatus, "pending");
  assert.equal(guide.user.isVerifiedGuide, false);
  assert.equal(
    (await call("/api/circles", guide.token, {
      title: "Blocked Before Review",
      description: "Should fail",
      moodTag: "calm",
    })).status,
    403,
  );

  // Admin reviews document, confirms double-confirm + re-auth required
  const adminToken = await adminLogin();
  const pendingList = await call("/api/admin/guides?status=pending", adminToken);
  assert.equal(pendingList.data.applications.length, 1);

  // Missing CONFIRM phrase rejected
  assert.equal(
    (await call(`/api/admin/guides/${guide.user.id}/review`, adminToken, {
      decision: "verified",
      confirmPhrase: "YES",
      adminEmail: ADMIN_EMAIL,
      adminPassword: ADMIN_PASS,
    })).status,
    400,
  );
  // Wrong admin password rejected
  assert.equal(
    (await call(`/api/admin/guides/${guide.user.id}/review`, adminToken, {
      decision: "verified",
      confirmPhrase: "CONFIRM",
      adminEmail: ADMIN_EMAIL,
      adminPassword: "WrongPassword!",
    })).status,
    403,
  );

  // Valid approval unlocks Circle creation & sends inbox notification
  await approveGuide(adminToken, guide.user.id);
  const notifs = await call("/api/notifications", guide.token);
  assert.ok(notifs.data.notifications.some((n) => n.kind === "guide_review" && n.title.includes("verified Guide")));

  const circleRes = await call("/api/circles", guide.token, {
    title: "Calm Sleep Nights",
    description: "Gentle bedtime resets.",
    moodTag: "calm",
  });
  assert.equal(circleRes.status, 201);
  const circleId = circleRes.data.circle.id;

  // Guide posts Guidance, Picture, Video, and FAQ
  assert.equal(
    (await call(`/api/circles/${circleId}/guides`, guide.token, {
      kind: "guidance",
      title: "Bedtime wind-down routine",
      body: "Dim screens 30 minutes before sleep and try slow exhales.",
      pinned: true,
    })).status,
    201,
  );
  assert.equal(
    (await call(`/api/circles/${circleId}/guides`, guide.token, {
      kind: "image",
      title: "Posture Diagram",
      body: "Relaxed shoulders checklist.",
      mediaUrl: SAMPLE_DOC,
      mediaMime: "image/png",
    })).status,
    201,
  );
  assert.equal(
    (await call(`/api/circles/${circleId}/guides`, guide.token, {
      kind: "video",
      title: "Box Breathing Walkthrough",
      body: "Follow along for 2 minutes.",
      mediaUrl: "https://example.com/breathing-guide.mp4",
    })).status,
    201,
  );

  // Smart FAQ rephrasing search: "can't sleep" matches "Bedtime wind-down routine"
  const faq = await call("/api/faqs?q=can't%20sleep%20awake", student.token);
  assert.equal(faq.status, 200);
  assert.ok(faq.data.items.length >= 1);
  assert.equal(faq.data.items[0].title, "Bedtime wind-down routine");

  // Joining notifies the Guide's Inbox
  assert.equal((await call(`/api/circles/${circleId}/join`, student.token, {})).status, 200);
  const guideInbox = await call("/api/notifications", guide.token);
  assert.ok(guideInbox.data.notifications.some((n) => n.kind === "circle_join"));
});

test("multi-user mood rooms, inbox notifications, E2EE peer flag, support tickets & admin chat clear", async (t) => {
  const { call, register, adminLogin } = await fixture(t);
  const a = await register("Aria");
  const b = await register("Ben");

  // Room match & join notification
  const r1 = await call("/api/rooms/match", a.token, {
    mood: "low",
    tags: ["Exam Pressure"],
  });
  const r2 = await call("/api/rooms/match", b.token, {
    mood: "low",
    tags: ["Exam Pressure"],
  });
  assert.equal(r1.data.room.id, r2.data.room.id);
  const aNotifs = await call("/api/notifications", a.token);
  assert.ok(aNotifs.data.notifications.some((n) => n.kind === "room_join"));

  // Silent toggle works
  const silentPatch = await call("/api/me", a.token, { notificationsSilent: true }, "PATCH");
  assert.equal(silentPatch.data.notificationsSilent, true);

  // Mark all read & clear inbox
  await call("/api/notifications/read", a.token, { all: true });
  assert.equal((await call("/api/notifications", a.token)).data.unreadCount, 0);
  await call("/api/notifications", a.token, undefined, "DELETE");
  assert.equal((await call("/api/notifications", a.token)).data.notifications.length, 0);

  // E2EE peer message metadata flag
  const invite = (await call("/api/invites", a.token, {})).data;
  const conn = (await call("/api/invites/redeem", b.token, { code: invite.code })).data;
  await call(`/api/connections/${conn.id}/accept`, a.token, {});
  await call(`/api/connections/${conn.id}/messages`, b.token, {
    body: JSON.stringify({ v: 1, alg: "x25519-xsalsa20-poly1305", n: "abc", c: "xyz" }),
    encrypted: true,
  });
  const msgs = await call(`/api/connections/${conn.id}/messages`, a.token);
  assert.equal(msgs.data.messages[0].encrypted, true);

  // Support ticket + Admin reply notifies user inbox
  const ticket = await call("/api/support/tickets", a.token, {
    category: "account",
    subject: "Need help",
    body: "Testing support ticket flow.",
  });
  assert.equal(ticket.status, 201);
  const adminToken = await adminLogin();
  const reply = await call(`/api/admin/tickets/${ticket.data.id}/reply`, adminToken, {
    reply: "Happy to help! Issue resolved.",
    status: "resolved",
  });
  assert.equal(reply.status, 200);
  const aAfter = await call("/api/notifications", a.token);
  assert.ok(aAfter.data.notifications.some((n) => n.kind === "support_reply"));

  // Admin clears peer chats with heavy confirmation
  const clear = await call("/api/admin/chats/clear", adminToken, {
    scope: "all",
    confirmPhrase: "CONFIRM",
    adminUsername: ADMIN_USERNAME,
    adminPassword: ADMIN_PASS,
  });
  assert.equal(clear.status, 200);
  assert.equal(clear.data.cleared, 1);

  // Admin can update avatar (preset & cropped base64)
  const avatarPatch = await call("/api/me", a.token, { avatarUrl: "preset:sun" }, "PATCH");
  assert.equal(avatarPatch.status, 200);
  assert.equal(avatarPatch.data.avatarUrl, "preset:sun");

  // Multi-admin creation & OTP verification
  const adminOtp = await call("/api/admin/me/verify/send", adminToken, { channel: "email" });
  assert.ok(adminOtp.data.devCode);
  const admVerified = await call("/api/admin/me/verify/confirm", adminToken, {
    channel: "email",
    code: adminOtp.data.devCode,
  });
  assert.equal(admVerified.data.admin.emailVerified, true);

  const secondAdmin = await call("/api/admin/admins", adminToken, {
    username: "ops_admin",
    email: "ops@moxie.test",
    confirmPhrase: "CONFIRM",
    adminUsername: ADMIN_USERNAME,
    adminPassword: ADMIN_PASS,
  });
  assert.equal(secondAdmin.status, 201);
  assert.equal(secondAdmin.data.admin.mustChangePassword, true);
  assert.equal(secondAdmin.data.admin.canAddAdmins, false);

  // Added admin logs in with default ADMIN_PASS, must change password first
  const opsLogin = await call("/api/admin/login", null, {
    username: "ops_admin",
    password: "ADMIN_PASS",
  });
  assert.equal(opsLogin.status, 200);
  assert.equal(opsLogin.data.admin.mustChangePassword, true);
  assert.equal((await call("/api/admin/overview", opsLogin.data.token)).status, 403);

  const opsChanged = await call("/api/admin/change-password", opsLogin.data.token, {
    newPassword: "OpsStrong!Password1",
  });
  assert.equal(opsChanged.status, 200);
  assert.equal(opsChanged.data.admin.mustChangePassword, false);
  assert.equal((await call("/api/admin/overview", opsLogin.data.token)).status, 200);

  // Non-owner admin cannot add more admins (generic 403)
  const denied = await call("/api/admin/admins", opsLogin.data.token, {
    username: "unauth_admin",
    email: "nope@moxie.test",
    confirmPhrase: "CONFIRM",
    adminUsername: "ops_admin",
    adminPassword: "OpsStrong!Password1",
  });
  assert.equal(denied.status, 403);

  // Admin audit log & DB explorer work
  const dbRes = await call("/api/admin/db/admin_audit_logs", adminToken);
  assert.equal(dbRes.status, 200);
  assert.ok(dbRes.data.rows.length >= 2);

  // Clear all user accounts requires heavy confirmation and preserves admins
  assert.equal(
    (await call("/api/admin/users/clear-all", adminToken, { confirmPhrase: "NO" })).status,
    400,
  );
  const clearedAll = await call("/api/admin/users/clear-all", adminToken, {
    confirmPhrase: "CONFIRM",
    adminUsername: ADMIN_USERNAME,
    adminPassword: ADMIN_PASS,
  });
  assert.equal(clearedAll.status, 200);
  assert.ok(clearedAll.data.deleted >= 2);
  assert.equal((await call("/api/admin/users", adminToken)).data.users.length, 0);
  assert.ok((await call("/api/admin/admins", adminToken)).data.admins.length >= 2);
});

test("music endpoint supports queryIndex 0|1|2", async (t) => {
  const { call, receivedSpotify } = await fixture(t);
  assert.equal((await call("/api/music?mood=low&queryIndex=1")).status, 200);
  assert.deepEqual(receivedSpotify, [{ mood: "low", queryIndex: 1 }]);
  assert.equal((await call("/api/music?mood=low&queryIndex=3")).status, 400);
});

test("companion chatbot detects crisis & exam stress, and typing indicators work", async (t) => {
  const { call, register } = await fixture(t);
  const a = await register("Kabir");
  const b = await register("Mira");

  // Unauthenticated rejected
  assert.equal(
    (await call("/api/companion", undefined, { message: "hello" })).status,
    401,
  );

  // Crisis safety triggers deterministic Tele-MANAS 14416 helpline
  const crisis = await call("/api/companion", a.token, {
    message: "I feel like I want to hurt myself",
    mood: "low",
  });
  assert.equal(crisis.status, 200);
  assert.equal(crisis.data.intent, "crisis");
  assert.equal(crisis.data.suggestGuide, true);
  assert.ok(crisis.data.reply.includes("14416"));

  // Exam stress returns tailored guidance and room/activity actions
  const exam = await call("/api/companion", a.token, {
    message: "My exam pressure is overwhelming this week",
    mood: "tense",
  });
  assert.equal(exam.status, 200);
  assert.equal(exam.data.intent, "exam_stress");
  assert.ok(Array.isArray(exam.data.actions) && exam.data.actions.length >= 1);

  // Personal context: "what is my name?" replies accurately using signed-in profile
  const askName = await call("/api/companion", a.token, {
    message: "what is my name?",
    mood: "calm",
  });
  assert.equal(askName.status, 200);
  assert.equal(askName.data.intent, "ask_name");
  assert.ok(askName.data.reply.includes("Kabir"));

  // Moxie feature guidance & honest general-question handling
  const feature = await call("/api/companion", a.token, {
    message: "How do mood rooms and room codes work?",
  });
  assert.equal(feature.data.intent, "app_rooms");

  const general = await call("/api/companion", a.token, {
    message: "what is the capital of France?",
  });
  assert.equal(general.data.intent, "general_question");

  // Follow-up choice "a" resolves cleanly
  const follow = await call("/api/companion", a.token, {
    message: "a",
    history: [
      { role: "assistant", text: "Would you like (a) a quick grounding reset, (b) practical steps, or (c) just being heard?" },
    ],
  });
  assert.equal(follow.data.intent, "followup_grounding");

  // Typing indicators show peer typing to others, never to self
  const setTyping = await call("/api/typing", a.token, {
    scope: "room",
    targetId: "room-test-1",
    typing: true,
  });
  assert.equal(setTyping.status, 200);
  const selfView = await call("/api/typing?scope=room&targetId=room-test-1", a.token);
  assert.equal(selfView.data.typing.length, 0);
  const peerView = await call("/api/typing?scope=room&targetId=room-test-1", b.token);
  assert.equal(peerView.data.typing.length, 1);
  assert.equal(peerView.data.typing[0].name, "Kabir");

  await call("/api/typing", a.token, {
    scope: "room",
    targetId: "room-test-1",
    typing: false,
  });
  const cleared = await call("/api/typing?scope=room&targetId=room-test-1", b.token);
  assert.equal(cleared.data.typing.length, 0);
});

test("admin profile updates, admin notifications, guide direct email & attachment chat work end-to-end", async (t) => {
  const { call, register, adminLogin } = await fixture(t);
  const adminToken = await adminLogin();

  // Admin updates profile (DOB, gender, preset avatar, alert mute toggle)
  const prof = await call(
    "/api/admin/me",
    adminToken,
    {
      dob: "1998-07-20",
      gender: "male",
      avatarUrl: "preset:moon",
      notificationsSilent: false,
    },
    "PATCH",
  );
  assert.equal(prof.status, 200);
  assert.equal(prof.data.admin.dob, "1998-07-20");
  assert.equal(prof.data.admin.gender, "male");
  assert.equal(prof.data.admin.avatarUrl, "preset:moon");
  assert.equal(prof.data.admin.notificationsSilent, false);
  assert.ok(prof.data.admin.age >= 20);

  // Applicant registers as specialist with credential doc -> triggers admin notification
  const applicant = await register("Dr. Meera", {
    email: "meera@moxie.test",
    role: "specialist",
    specialty: "Psychologist",
    licenseNumber: "RCI-7788",
    docName: "license.png",
    docMime: "image/png",
    docData: SAMPLE_DOC,
  });

  const adminNotifs1 = await call("/api/admin/notifications", adminToken);
  assert.equal(adminNotifs1.status, 200);
  assert.ok(adminNotifs1.data.unreadCount >= 1);
  assert.ok(adminNotifs1.data.notifications.some((n) => n.kind === "guide_application"));

  // Admin emails applicant directly -> logged in Guide chat + user notified
  const mailRes = await call(
    `/api/admin/guides/${applicant.user.id}/email`,
    adminToken,
    {
      subject: "Need back side of certificate",
      body: "Please upload the stamped back page of your license.",
    },
  );
  assert.equal(mailRes.status, 200);
  assert.equal(mailRes.data.ok, true);

  // Admin sends message with image attachment inside Guide Verification Chat
  const admMsg = await call(
    `/api/admin/guides/${applicant.user.id}/messages`,
    adminToken,
    {
      body: "See example of the required stamp format.",
      attachmentName: "sample.png",
      attachmentMime: "image/png",
      attachmentData: SAMPLE_DOC,
      alsoEmail: false,
    },
  );
  assert.equal(admMsg.status, 201);
  assert.equal(admMsg.data.message.hasAttachment, true);

  // User reads messages & fetches attachment safely
  const userMsgs = await call("/api/guide/messages", applicant.token);
  assert.equal(userMsgs.status, 200);
  assert.equal(userMsgs.data.messages.length, 2);
  const attMsg = userMsgs.data.messages.find((m) => m.hasAttachment);
  assert.ok(attMsg);
  const userAttRes = await fetch(
    `${userMsgs.base}/api/guide/messages/${attMsg.id}/attachment`,
    { headers: { Authorization: `Bearer ${applicant.token}` } },
  );
  assert.equal(userAttRes.status, 200);
  assert.equal(userAttRes.headers.get("content-type"), "image/png");

  // User replies with PDF attachment -> notifies admin
  const pdfData = "data:application/pdf;base64,JVBERi0xLjQK";
  const userReply = await call("/api/guide/messages", applicant.token, {
    body: "Here is my full stamped PDF certificate.",
    attachmentName: "stamped.pdf",
    attachmentMime: "application/pdf",
    attachmentData: pdfData,
  });
  assert.equal(userReply.status, 201);

  const adminNotifs2 = await call("/api/admin/notifications", adminToken);
  assert.ok(adminNotifs2.data.notifications.some((n) => n.kind === "guide_message"));

  // Admin marks all notifications read
  const readAll = await call("/api/admin/notifications/read", adminToken, { all: true });
  assert.equal(readAll.status, 200);
  const adminNotifs3 = await call("/api/admin/notifications", adminToken);
  assert.equal(adminNotifs3.data.unreadCount, 0);

  // Admin downloads applicant's PDF attachment
  const admAttRes = await fetch(
    `${userMsgs.base}/api/admin/guides/${applicant.user.id}/messages/${userReply.data.message.id}/attachment`,
    { headers: { Authorization: `Bearer ${adminToken}` } },
  );
  assert.equal(admAttRes.status, 200);
  assert.equal(admAttRes.headers.get("content-type"), "application/pdf");

  // User Inbox includes guide_email & guide_message notifications
  const uNotifs = await call("/api/notifications", applicant.token);
  assert.ok(uNotifs.data.notifications.some((n) => n.kind === "guide_email"));
  assert.ok(uNotifs.data.notifications.some((n) => n.kind === "guide_message"));
});
