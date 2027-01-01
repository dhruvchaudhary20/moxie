import test from "node:test";
import assert from "node:assert/strict";
import { createApi } from "../server/app.mjs";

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
    return { status: response.status, data: await response.json() };
  };
  let counter = 0;
  const register = async (name, extra = {}) => {
    counter++;
    const email = extra.email ?? `user${counter}@moxie.test`;
    const password = extra.password ?? "safe-password-123";
    const result = await call("/api/auth/register", null, {
      email,
      password,
      name,
      role: extra.role ?? "student",
      specialty: extra.specialty,
      bio: extra.bio,
      consent: true,
    });
    assert.equal(result.status, 201, JSON.stringify(result.data));
    return { ...result.data, email, password };
  };
  return {
    call,
    register,
    receivedSpotify,
    advance: (ms) => {
      time += ms;
    },
  };
}

test("auth register, duplicate email, login, logout, and role guide badge", async (t) => {
  const { call, register } = await fixture(t);
  assert.equal((await call("/api/health")).data.app, "moxie");
  assert.equal((await call("/api/me")).status, 401);

  assert.equal(
    (
      await call("/api/auth/register", null, {
        email: "bad@moxie.test",
        password: "password123",
        name: "No Consent",
        role: "student",
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await call("/api/auth/register", null, {
        email: "short@moxie.test",
        password: "123",
        name: "Short",
        role: "student",
        consent: true,
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await call("/api/auth/register", null, {
        email: "spec@moxie.test",
        password: "password123",
        name: "Missing Specialty",
        role: "specialist",
        consent: true,
      })
    ).status,
    400,
  );

  const guide = await register("Dr. Maya", {
    email: "maya@moxie.test",
    role: "specialist",
    specialty: "Therapist",
    bio: "Helping students build steady routines.",
  });
  assert.equal(guide.user.isVerifiedGuide, true);
  assert.equal(guide.user.specialty, "Therapist");

  // Duplicate email rejected (case-insensitive & whitespace-trimmed)
  assert.equal(
    (
      await call("/api/auth/register", null, {
        email: "  MAYA@moxie.test  ",
        password: "password123",
        name: "Duplicate",
        role: "general",
        consent: true,
      })
    ).status,
    409,
  );

  // Bad password rejected
  assert.equal(
    (
      await call("/api/auth/login", null, {
        email: "maya@moxie.test",
        password: "wrong-password",
      })
    ).status,
    401,
  );

  // Valid login returns new session token
  const login = await call("/api/auth/login", null, {
    email: "maya@moxie.test",
    password: guide.password,
  });
  assert.equal(login.status, 200);
  assert.equal(login.data.user.isVerifiedGuide, true);

  // Logout invalidates only that token
  assert.equal((await call("/api/auth/logout", login.data.token, {})).status, 200);
  assert.equal((await call("/api/me", login.data.token)).status, 401);
  assert.equal((await call("/api/me", guide.token)).status, 200);
});

test("expert-led circles: specialist creation, guidance cards, join/chat, and leave", async (t) => {
  const { call, register } = await fixture(t);
  const student = await register("Sam", { role: "student" });
  const guide = await register("Dr. Lin", {
    role: "specialist",
    specialty: "Counselor",
  });

  // Non-specialist cannot create a Circle
  assert.equal(
    (
      await call("/api/circles", student.token, {
        title: "Unauthorized",
        description: "Should fail",
        moodTag: "calm",
      })
    ).status,
    403,
  );

  // Specialist creates Circle
  const created = await call("/api/circles", guide.token, {
    title: "Calm Exam Nights",
    description: "Short grounding routines before exams.",
    moodTag: "tense",
  });
  assert.equal(created.status, 201);
  const circleId = created.data.circle.id;

  // Student cannot post guidance or read messages before joining
  assert.equal(
    (
      await call(`/api/circles/${circleId}/guides`, student.token, {
        title: "Nope",
        body: "Not allowed",
      })
    ).status,
    403,
  );
  assert.equal(
    (await call(`/api/circles/${circleId}/messages`, student.token)).status,
    403,
  );

  // Guide posts two reusable Guidance Cards (one pinned)
  const g1 = await call(`/api/circles/${circleId}/guides`, guide.token, {
    title: "First routine",
    body: "Step 1: Unclench your jaw.",
    pinned: false,
  });
  assert.equal(g1.status, 201);
  const g2 = await call(`/api/circles/${circleId}/guides`, guide.token, {
    title: "Pinned reset",
    body: "Inhale 4s, hold 4s, exhale 4s.",
    pinned: true,
  });
  assert.equal(g2.status, 201);

  // Filter circles by mood
  const filtered = await call("/api/circles?mood=tense", student.token);
  assert.equal(filtered.data.circles.length, 1);
  assert.equal(filtered.data.circles[0].guideCount, 2);

  // Join circle -> immediately read pinned-first guidance cards
  assert.equal(
    (await call(`/api/circles/${circleId}/join`, student.token, {})).status,
    200,
  );
  const detail = await call(`/api/circles/${circleId}`, student.token);
  assert.equal(detail.data.guides.length, 2);
  assert.equal(detail.data.guides[0].title, "Pinned reset");

  // Group Q&A message
  assert.equal(
    (
      await call(`/api/circles/${circleId}/messages`, student.token, {
        body: "Thanks, this helped before my lab!",
      })
    ).status,
    201,
  );
  const msgs = await call(`/api/circles/${circleId}/messages`, guide.token);
  assert.equal(msgs.data.messages.length, 1);
  assert.equal(msgs.data.messages[0].sender.name, "Sam");

  // Pin toggle & delete by Guide
  assert.equal(
    (
      await call(
        `/api/circles/${circleId}/guides/${g1.data.guide.id}`,
        guide.token,
        { pinned: true },
        "PATCH",
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await call(
        `/api/circles/${circleId}/guides/${g2.data.guide.id}`,
        guide.token,
        undefined,
        "DELETE",
      )
    ).status,
    200,
  );

  // Student leaves circle anytime
  assert.equal(
    (
      await call(
        `/api/circles/${circleId}/leave`,
        student.token,
        undefined,
        "DELETE",
      )
    ).status,
    200,
  );
  assert.equal(
    (await call(`/api/circles/${circleId}/messages`, student.token)).status,
    403,
  );
});

test("multi-user mood rooms: auto-match with tags, custom code, private room, leave cleanup & expiry", async (t) => {
  const { call, register, advance } = await fixture(t);
  const a = await register("Aria");
  const b = await register("Ben");
  const c = await register("Cam");

  // Auto-match creates a new room when none exists
  const first = await call("/api/rooms/match", a.token, {
    mood: "low",
    tags: ["Exam Pressure", "Overthinking"],
  });
  assert.equal(first.status, 201);
  assert.equal(first.data.matched, false);
  const matchedRoomId = first.data.room.id;

  // Second user with overlapping mood+tag matches into same room
  const second = await call("/api/rooms/match", b.token, {
    mood: "low",
    tags: ["Exam Pressure"],
  });
  assert.equal(second.status, 200);
  assert.equal(second.data.matched, true);
  assert.equal(second.data.room.id, matchedRoomId);
  assert.equal(second.data.room.memberCount, 2);

  // Private custom room is NOT returned by auto-match, only joinable by code
  const custom = await call("/api/rooms", c.token, {
    mood: "low",
    name: "Late Night Study",
    tags: ["Exam Pressure"],
    isPrivate: true,
    maxMembers: 2,
  });
  assert.equal(custom.status, 201);
  assert.equal(custom.data.room.code.length, 6);

  // Join custom room via code (case/space-insensitive)
  const joined = await call("/api/rooms/join", a.token, {
    code: ` ${custom.data.room.code.toLowerCase()} `,
  });
  assert.equal(joined.status, 200);
  assert.equal(joined.data.room.memberCount, 2);

  // Room is full (maxMembers: 2)
  assert.equal(
    (
      await call("/api/rooms/join", b.token, {
        code: custom.data.room.code,
      })
    ).status,
    409,
  );

  // Messaging inside room
  assert.equal(
    (
      await call(`/api/rooms/${matchedRoomId}/messages`, a.token, {
        body: "Deep breaths everyone.",
      })
    ).status,
    201,
  );
  assert.equal(
    (await call(`/api/rooms/${matchedRoomId}/messages`, c.token)).status,
    403,
  );
  const roomMsgs = await call(
    `/api/rooms/${matchedRoomId}/messages`,
    b.token,
  );
  assert.equal(roomMsgs.data.messages.length, 1);

  // Leaving deletes the room only when last member leaves
  const leave1 = await call(
    `/api/rooms/${matchedRoomId}/leave`,
    a.token,
    undefined,
    "DELETE",
  );
  assert.equal(leave1.data.deleted, false);
  const leave2 = await call(
    `/api/rooms/${matchedRoomId}/leave`,
    b.token,
    undefined,
    "DELETE",
  );
  assert.equal(leave2.data.deleted, true);

  // Room expires after 24 hours
  advance(86400001);
  assert.deepEqual((await call("/api/rooms", c.token)).data.rooms, []);
});

test("friend invites, remove connection, report+block, discovery & deletion", async (t) => {
  const { call, register, advance } = await fixture(t);
  const a = await register("River");
  const b = await register("Sky");
  const c = await register("Ash");

  const invite = (await call("/api/invites", a.token, {})).data;
  const conn = (
    await call("/api/invites/redeem", b.token, { code: invite.code })
  ).data;
  assert.equal(
    (await call("/api/invites/redeem", c.token, { code: invite.code })).status,
    404,
  );
  const path = `/api/connections/${conn.id}`;
  assert.equal(
    (await call(path + "/messages", b.token, { body: "Too soon" })).status,
    403,
  );
  assert.equal((await call(path + "/accept", b.token, {})).status, 403);
  assert.equal((await call(path + "/accept", a.token, {})).status, 200);
  assert.equal(
    (await call(path + "/messages", b.token, { body: "Hello, friend" })).status,
    201,
  );
  assert.equal((await call(path + "/messages", c.token)).status, 404);

  // Accepted connection can be removed directly via DELETE /api/connections/:id
  assert.equal((await call(path, a.token, undefined, "DELETE")).status, 200);
  assert.deepEqual((await call("/api/connections", b.token)).data.connections, []);

  // Re-invite, accept, then report & block
  const invite2 = (await call("/api/invites", a.token, {})).data;
  const conn2 = (
    await call("/api/invites/redeem", b.token, { code: invite2.code })
  ).data;
  await call(`/api/connections/${conn2.id}/accept`, a.token, {});
  assert.equal(
    (
      await call("/api/reports", a.token, {
        peerId: b.user.id,
        reason: "Unwanted messages",
      })
    ).status,
    200,
  );
  assert.equal(
    (await call(`/api/connections/${conn2.id}/messages`, b.token, { body: "Blocked" })).status,
    404,
  );

  // Similar-mood discovery expires after 24h
  await call("/api/me", a.token, { mood: "low", discoverable: true }, "PATCH");
  await call("/api/me", c.token, { mood: "low", discoverable: true }, "PATCH");
  assert.equal((await call("/api/peers", a.token)).data.peers.length, 1);
  advance(86400001);
  assert.deepEqual((await call("/api/peers", a.token)).data.peers, []);

  // Deletion invalidates session
  assert.equal((await call("/api/me", a.token, undefined, "DELETE")).status, 200);
  assert.equal((await call("/api/me", a.token)).status, 401);
});

test("music endpoint supports optional queryIndex 0|1|2 and rejects invalid values", async (t) => {
  const { call, receivedSpotify } = await fixture(t);
  const r0 = await call("/api/music?mood=low");
  assert.equal(r0.status, 200);
  assert.equal(r0.data.queryIndex, 0);

  const r2 = await call("/api/music?mood=tense&queryIndex=2");
  assert.equal(r2.status, 200);
  assert.equal(r2.data.queryIndex, 2);

  assert.deepEqual(receivedSpotify, [
    { mood: "low", queryIndex: 0 },
    { mood: "tense", queryIndex: 2 },
  ]);
  assert.equal((await call("/api/music?mood=low&queryIndex=3")).status, 400);
  assert.equal((await call("/api/music?mood=__proto__")).status, 400);
});

test("auth and per-account isolation block unauthorized access to another user's data", async (t) => {
  const { call, register } = await fixture(t);
  const alice = await register("Alice", { email: "alice@moxie.test" });
  const bob = await register("Bob", { email: "bob@moxie.test" });

  // Wrong password or missing token fails cleanly
  assert.equal(
    (
      await call("/api/auth/login", undefined, {
        email: "alice@moxie.test",
        password: "wrong-password",
      })
    ).status,
    401,
  );
  assert.equal((await call("/api/me")).status, 401);

  // Bob cannot inspect Alice's private room or messages
  const roomRes = await call("/api/rooms", alice.token, {
    mood: "calm",
    isPrivate: true,
    name: "Alice Private",
  });
  const roomId = roomRes.data.room.id;
  assert.equal((await call(`/api/rooms/${roomId}`, bob.token)).status, 403);
  assert.equal(
    (await call(`/api/rooms/${roomId}/messages`, bob.token)).status,
    403,
  );
  assert.equal(
    (
      await call(`/api/rooms/${roomId}/messages`, bob.token, {
        body: "Intrusion",
      })
    ).status,
    403,
  );
  // Bob's room list never includes Alice's room
  const bobRooms = await call("/api/rooms", bob.token);
  assert.equal(bobRooms.data.rooms.length, 0);
});
