(() => {
  const STORE_KEY = "moxie.admin.token";
  let token = sessionStorage.getItem(STORE_KEY) || "";
  let currentTab = "overview";
  let activeAdmin = null;
  let pendingAction = null;

  const $ = (id) => document.getElementById(id);
  const esc = (v) =>
    String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const fmtDate = (ms) => {
    if (!ms) return "—";
    try {
      return new Date(Number(ms)).toLocaleString();
    } catch {
      return "—";
    }
  };

  function toast(msg, isErr = false) {
    const el = $("global-toast");
    el.textContent = msg;
    el.className = isErr ? "toast err" : "toast";
    setTimeout(() => el.classList.add("hidden"), 5000);
  }

  async function api(path, options = {}) {
    const res = await fetch(path, {
      method: options.method || "GET",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && token && path !== "/api/admin/login") {
      token = "";
      sessionStorage.removeItem(STORE_KEY);
      showLogin();
    }
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  function showLogin() {
    $("app-view").classList.add("hidden");
    $("setup-view").classList.add("hidden");
    $("login-view").classList.remove("hidden");
  }

  function showSetup() {
    $("login-view").classList.add("hidden");
    $("app-view").classList.add("hidden");
    $("setup-view").classList.remove("hidden");
  }

  function showApp(admin) {
    activeAdmin = admin;
    $("login-view").classList.add("hidden");
    $("setup-view").classList.add("hidden");
    $("app-view").classList.remove("hidden");
    $("admin-actor").textContent = admin?.username || "Admin";
    void renderTab(currentTab);
  }

  function openHeavyConfirm({ title, warning, execute }) {
    pendingAction = execute;
    $("confirm-title").textContent = title;
    $("confirm-warning").textContent = warning;
    $("confirm-ack").checked = false;
    $("confirm-next").disabled = true;
    $("confirm-step-1").classList.remove("hidden");
    $("confirm-step-2").classList.add("hidden");
    $("confirm-phrase").value = "";
    $("reauth-user").value = activeAdmin?.username || "";
    $("reauth-pass").value = "";
    $("confirm-error").classList.add("hidden");
    $("confirm-modal").classList.remove("hidden");
  }

  function closeConfirm() {
    pendingAction = null;
    $("confirm-modal").classList.add("hidden");
  }

  $("confirm-ack").addEventListener("change", (e) => {
    $("confirm-next").disabled = !e.target.checked;
  });
  $("confirm-next").addEventListener("click", () => {
    $("confirm-step-1").classList.add("hidden");
    $("confirm-step-2").classList.remove("hidden");
    $("confirm-phrase").focus();
  });
  $("confirm-cancel-1").addEventListener("click", closeConfirm);
  $("confirm-cancel-2").addEventListener("click", closeConfirm);
  $("confirm-step-2").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!pendingAction) return;
    const phrase = $("confirm-phrase").value.trim();
    const adminUsername = $("reauth-user").value.trim();
    const adminPassword = $("reauth-pass").value;
    $("confirm-error").classList.add("hidden");
    $("confirm-submit").disabled = true;
    try {
      await pendingAction({
        confirmPhrase: phrase,
        adminUsername,
        adminPassword,
      });
      closeConfirm();
      await renderTab(currentTab);
    } catch (err) {
      $("confirm-error").textContent = err.message;
      $("confirm-error").classList.remove("hidden");
    } finally {
      $("confirm-submit").disabled = false;
    }
  });

  $("doc-close").addEventListener("click", () => {
    $("doc-body").innerHTML = "";
    $("doc-modal").classList.add("hidden");
  });

  async function viewGuideDoc(userId, docName, docMime) {
    $("doc-title").textContent = docName || "Credential Document";
    $("doc-body").innerHTML = `<p class="muted">Loading document…</p>`;
    $("doc-modal").classList.remove("hidden");
    try {
      const res = await fetch(`/api/admin/guides/${userId}/doc`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Could not load document.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      if ((docMime || blob.type).startsWith("image/")) {
        $("doc-body").innerHTML = `<img src="${url}" alt="Credential" />`;
      } else {
        $("doc-body").innerHTML = `<iframe src="${url}"></iframe>`;
      }
    } catch (err) {
      $("doc-body").innerHTML = `<div class="banner err">${esc(err.message)}</div>`;
    }
  }

  $("edit-cancel").addEventListener("click", () => {
    $("edit-user-modal").classList.add("hidden");
  });
  $("edit-user-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const uid = $("edit-uid").value;
    const payload = {
      name: $("edit-name").value.trim(),
      role: $("edit-role").value,
      verificationStatus: $("edit-vstatus").value,
      emailVerified: $("edit-email-ver").checked,
      phoneVerified: $("edit-phone-ver").checked,
    };
    $("edit-user-modal").classList.add("hidden");
    openHeavyConfirm({
      title: "Confirm Account Modification",
      warning: `Modify account ${uid}: name="${payload.name}", role=${payload.role}, verificationStatus=${payload.verificationStatus}.`,
      execute: async (creds) => {
        await api(`/api/admin/users/${uid}`, {
          method: "PATCH",
          body: { ...payload, ...creds },
        });
        toast("User account updated and logged.");
      },
    });
  });

  async function renderTab(tab) {
    currentTab = tab;
    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === tab);
    });
    const titles = {
      overview: "Overview",
      guides: "Guide Credential Approvals",
      users: "Accounts Management",
      chats: "Chat Monitoring & Clearing",
      tickets: "Customer Support Tickets",
      admins: "Admin Accounts & Verification",
      db: "Database Explorer",
    };
    $("page-title").textContent = titles[tab] || "Admin";
    const content = $("content");
    content.innerHTML =
      tab === "overview"
        ? `<div class="skel-grid">${'<div class="skel kpi-s"></div>'.repeat(6)}</div><div class="skel card-s" style="height:220px"></div>`
        : `<div class="skel bar-s" style="max-width:340px"></div>${'<div class="skel row-s"></div>'.repeat(4)}<div class="skel card-s"></div>`;

    try {
      if (tab === "overview") {
        const data = await api("/api/admin/overview");
        $("storage-label").textContent = `Storage: ${data.storage.toUpperCase()}`;
        const c = data.counts;
        toggleBadge("badge-guides", c.pendingGuides);
        toggleBadge("badge-tickets", c.openTickets);
        content.innerHTML = `
          <div class="kpi-grid">
            ${kpi(c.users, "Total Users")}
            ${kpi(c.pendingGuides, "Pending Guides")}
            ${kpi(c.verifiedGuides, "Verified Guides")}
            ${kpi(c.openTickets, "Open Support Tickets")}
            ${kpi(c.circles, "Circles")}
            ${kpi(c.rooms, "Active Mood Rooms")}
            ${kpi(c.connections, "Peer Connections")}
            ${kpi(c.messages, "Total Messages")}
            ${kpi(c.reports, "Safety Reports")}
          </div>
          <div class="card">
            <h3>Recent Admin Audit Log</h3>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Time</th><th>Admin</th><th>Action</th><th>Target</th><th>Detail</th></tr></thead>
                <tbody>
                  ${data.recentLogs.map((l) => `<tr>
                    <td class="tiny">${esc(fmtDate(l.created))}</td>
                    <td>${esc(l.admin_email)}</td>
                    <td><span class="chip">${esc(l.action)}</span></td>
                    <td class="tiny">${esc(l.target_type)}:${esc(String(l.target_id).slice(0, 12))}</td>
                    <td class="tiny muted">${esc(l.detail)}</td>
                  </tr>`).join("") || `<tr><td colspan="5" class="muted">No audit entries yet.</td></tr>`}
                </tbody>
              </table>
            </div>
          </div>`;
      } else if (tab === "admins") {
        const [meRes, listRes] = await Promise.all([
          api("/api/admin/me"),
          api("/api/admin/admins"),
        ]);
        activeAdmin = meRes.admin;
        content.innerHTML = `
          <div class="card">
            <h3>Your Admin Verification (${esc(activeAdmin.username)})</h3>
            <p class="tiny muted">Verify your admin email (Brevo / Resend) and mobile number (Twilio).</p>
            <div class="table-wrap">
              <table>
                <tbody>
                  <tr>
                    <td><strong>Email:</strong> ${esc(activeAdmin.email || "—")}</td>
                    <td>${activeAdmin.emailVerified ? '<span class="chip verified">Verified</span>' : '<button class="btn subtle" id="adm-ver-email">Send Email OTP</button>'}</td>
                  </tr>
                  <tr>
                    <td><strong>Mobile:</strong> ${esc(activeAdmin.phone || "—")}</td>
                    <td>${activeAdmin.phoneVerified ? '<span class="chip verified">Verified</span>' : '<button class="btn subtle" id="adm-ver-sms">Send SMS OTP</button>'}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div id="adm-otp-box" class="hidden" style="margin-top:12px">
              <form id="adm-otp-form" style="max-width:340px">
                <input type="hidden" id="adm-otp-channel" />
                <label>Enter 6-digit verification code</label>
                <input id="adm-otp-code" type="text" maxlength="6" required />
                <button type="submit" class="btn primary">Verify</button>
              </form>
            </div>
          </div>

          <div class="card">
            <h3>All Admin Accounts (${listRes.admins.length})</h3>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Username</th><th>Email</th><th>Mobile</th><th>Last Login</th><th>Action</th></tr></thead>
                <tbody>
                  ${listRes.admins.map((a) => `<tr>
                    <td><strong>${esc(a.username)}</strong> ${a.id === activeAdmin.id ? '<span class="chip">You</span>' : ""}</td>
                    <td class="tiny">${esc(a.email || "—")} ${a.emailVerified ? "✅" : ""}</td>
                    <td class="tiny">${esc(a.phone || "—")} ${a.phoneVerified ? "✅" : ""}</td>
                    <td class="tiny muted">${esc(fmtDate(a.lastLoginAt))}</td>
                    <td>${listRes.admins.length > 1 ? `<button class="btn danger" data-del-admin="${esc(a.id)}" data-uname="${esc(a.username)}">Remove</button>` : '<span class="tiny muted">Primary</span>'}</td>
                  </tr>`).join("")}
                </tbody>
              </table>
            </div>
          </div>

          <div class="card">
            <h3>Add Another Admin Account</h3>
            <form id="new-admin-form" style="max-width:420px">
              <label>Username</label>
              <input name="username" type="text" required placeholder="e.g., support_lead" />
              <label>Email</label>
              <input name="email" type="email" required placeholder="lead@domain.com" />
              <label>Mobile (E.164 with country code)</label>
              <input name="phone" type="text" required placeholder="+919876543210" />
              <label>Strong Password</label>
              <input name="password" type="password" required />
              <button type="submit" class="btn primary">Continue to Confirmation</button>
            </form>
          </div>`;

        const triggerAdminOtp = async (channel) => {
          try {
            const res = await api("/api/admin/me/verify/send", {
              method: "POST",
              body: { channel },
            });
            $("adm-otp-channel").value = channel;
            $("adm-otp-box").classList.remove("hidden");
            toast(
              res.delivered
                ? `Verification code sent via ${channel}.`
                : res.devCode
                  ? `Dev code (${channel}): ${res.devCode}`
                  : `Sender not configured on server (${res.reason || "missing env"}).`,
            );
          } catch (err) {
            toast(err.message, true);
          }
        };
        if ($("adm-ver-email")) $("adm-ver-email").addEventListener("click", () => void triggerAdminOtp("email"));
        if ($("adm-ver-sms")) $("adm-ver-sms").addEventListener("click", () => void triggerAdminOtp("sms"));
        $("adm-otp-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          try {
            await api("/api/admin/me/verify/confirm", {
              method: "POST",
              body: { channel: $("adm-otp-channel").value, code: $("adm-otp-code").value.trim() },
            });
            toast("Admin contact verified!");
            await renderTab("admins");
          } catch (err) {
            toast(err.message, true);
          }
        });
        $("new-admin-form").addEventListener("submit", (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const payload = {
            username: fd.get("username"),
            email: fd.get("email"),
            phone: fd.get("phone"),
            password: fd.get("password"),
          };
          openHeavyConfirm({
            title: `Create Admin: ${payload.username}`,
            warning: `Grant full admin privileges to "${payload.username}" (${payload.email}).`,
            execute: async (creds) => {
              await api("/api/admin/admins", {
                method: "POST",
                body: { ...payload, ...creds },
              });
              toast(`Admin "${payload.username}" created.`);
            },
          });
        });
        content.querySelectorAll("[data-del-admin]").forEach((btn) =>
          btn.addEventListener("click", () => {
            openHeavyConfirm({
              title: `Remove Admin: ${btn.dataset.uname}`,
              warning: `Revoke admin access for "${btn.dataset.uname}" immediately.`,
              execute: async (creds) => {
                await api(`/api/admin/admins/${btn.dataset.delAdmin}`, {
                  method: "DELETE",
                  body: creds,
                });
                toast(`Removed admin "${btn.dataset.uname}".`);
              },
            });
          }),
        );
      } else if (tab === "guides") {
        const data = await api("/api/admin/guides");
        const pendingCount = data.applications.filter((a) => a.status === "pending").length;
        toggleBadge("badge-guides", pendingCount);
        content.innerHTML = `
          <div class="card">
            <p class="tiny muted">Guides stay locked as <code>pending</code> until you inspect their degree/certification document and approve them here.</p>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Applicant</th><th>Specialty &amp; License</th><th>Document</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  ${data.applications.map((a) => `<tr>
                    <td><strong>${esc(a.fullName)}</strong><br><span class="tiny muted">${esc(a.email || a.phone || "")}</span></td>
                    <td>${esc(a.specialty)}<br><span class="tiny muted">ID: ${esc(a.licenseNumber)}</span></td>
                    <td><button class="btn subtle" data-view-doc="${esc(a.userId)}" data-doc-name="${esc(a.docName)}" data-doc-mime="${esc(a.docMime)}">Inspect ${esc(a.docName)}</button></td>
                    <td><span class="chip ${esc(a.status)}">${esc(a.status)}</span>${a.adminNote ? `<br><span class="tiny muted">${esc(a.adminNote)}</span>` : ""}</td>
                    <td class="btn-group">
                      ${a.status !== "verified" ? `<button class="btn ok" data-approve="${esc(a.userId)}" data-name="${esc(a.fullName)}">Approve</button>` : ""}
                      ${a.status !== "rejected" ? `<button class="btn danger" data-reject="${esc(a.userId)}" data-name="${esc(a.fullName)}">Reject</button>` : ""}
                    </td>
                  </tr>`).join("") || `<tr><td colspan="5" class="muted">No Guide applications yet.</td></tr>`}
                </tbody>
              </table>
            </div>
          </div>`;
        content.querySelectorAll("[data-view-doc]").forEach((btn) =>
          btn.addEventListener("click", () =>
            void viewGuideDoc(btn.dataset.viewDoc, btn.dataset.docName, btn.dataset.docMime),
          ),
        );
        content.querySelectorAll("[data-approve]").forEach((btn) =>
          btn.addEventListener("click", () => {
            openHeavyConfirm({
              title: `Approve Guide: ${btn.dataset.name}`,
              warning: "This unlocks creating Circles and posting Guidance, videos, and pictures for this account.",
              execute: async (creds) => {
                await api(`/api/admin/guides/${btn.dataset.approve}/review`, {
                  method: "POST",
                  body: { decision: "verified", ...creds },
                });
                toast("Guide approved and notified.");
              },
            });
          }),
        );
        content.querySelectorAll("[data-reject]").forEach((btn) =>
          btn.addEventListener("click", () => {
            const note = prompt("Optional reason shown to the applicant:", "Please upload a clearer certification photo or valid registration number.");
            if (note === null) return;
            openHeavyConfirm({
              title: `Reject Guide: ${btn.dataset.name}`,
              warning: `Reject application with note: "${note}"`,
              execute: async (creds) => {
                await api(`/api/admin/guides/${btn.dataset.reject}/review`, {
                  method: "POST",
                  body: { decision: "rejected", note, ...creds },
                });
                toast("Application marked rejected.");
              },
            });
          }),
        );
      } else if (tab === "users") {
        await renderUsersTable("");
      } else if (tab === "chats") {
        const data = await api("/api/admin/chats");
        content.innerHTML = `
          <div class="card">
            <div class="row-between">
              <h3>Bulk Clear Controls</h3>
              <div class="btn-group">
                <button class="btn danger" data-clear="rooms">Clear All Rooms</button>
                <button class="btn danger" data-clear="circles">Clear All Circles</button>
                <button class="btn danger" data-clear="peers">Clear All Peer Chats</button>
                <button class="btn danger" data-clear="all">Clear EVERY Chat</button>
              </div>
            </div>
          </div>

          <div class="card">
            <h3>1-on-1 Peer Threads <span class="chip e2ee">🔒 End-to-end encrypted — metadata only</span></h3>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Participants</th><th>Status</th><th>Messages (E2EE)</th><th>Action</th></tr></thead>
                <tbody>
                  ${data.peerThreads.map((t) => `<tr>
                    <td>${esc(t.sender_name)} ↔ ${esc(t.recipient_name)}</td>
                    <td><span class="chip">${esc(t.status)}</span></td>
                    <td>${esc(t.message_count)} (${esc(t.encrypted_count)} encrypted)</td>
                    <td><button class="btn danger" data-clear="connection" data-id="${esc(t.id)}">Clear Thread</button></td>
                  </tr>`).join("") || `<tr><td colspan="4" class="muted">No peer threads.</td></tr>`}
                </tbody>
              </table>
            </div>
          </div>

          <div class="card">
            <h3>Mood Rooms (${data.rooms.length})</h3>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Code</th><th>Room</th><th>Mood</th><th>Msgs</th><th>Action</th></tr></thead>
                <tbody>
                  ${data.rooms.map((r) => `<tr>
                    <td><code>${esc(r.code)}</code></td>
                    <td>${esc(r.name)} ${r.is_private ? '<span class="chip">Private</span>' : ""}</td>
                    <td>${esc(r.mood)}</td>
                    <td>${esc(r.message_count)}</td>
                    <td><button class="btn danger" data-clear="room" data-id="${esc(r.id)}">Clear Msgs</button></td>
                  </tr>`).join("") || `<tr><td colspan="5" class="muted">No active rooms.</td></tr>`}
                </tbody>
              </table>
            </div>
          </div>

          <div class="card">
            <h3>Circles (${data.circles.length})</h3>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Title</th><th>Mood</th><th>Msgs</th><th>Action</th></tr></thead>
                <tbody>
                  ${data.circles.map((c) => `<tr>
                    <td>${esc(c.title)}</td>
                    <td>${esc(c.mood_tag)}</td>
                    <td>${esc(c.message_count)}</td>
                    <td><button class="btn danger" data-clear="circle" data-id="${esc(c.id)}">Clear Msgs</button></td>
                  </tr>`).join("") || `<tr><td colspan="4" class="muted">No circles.</td></tr>`}
                </tbody>
              </table>
            </div>
          </div>`;
        content.querySelectorAll("[data-clear]").forEach((btn) =>
          btn.addEventListener("click", () => {
            const scope = btn.dataset.clear;
            const targetId = btn.dataset.id;
            openHeavyConfirm({
              title: `Clear Chats (${scope})`,
              warning: `This permanently deletes messages for scope="${scope}"${targetId ? ` (id=${targetId})` : ""}.`,
              execute: async (creds) => {
                const res = await api("/api/admin/chats/clear", {
                  method: "POST",
                  body: { scope, targetId, ...creds },
                });
                toast(`Cleared ${res.cleared} message(s).`);
              },
            });
          }),
        );
      } else if (tab === "tickets") {
        const data = await api("/api/admin/tickets");
        toggleBadge(
          "badge-tickets",
          data.tickets.filter((t) => t.status === "open").length,
        );
        content.innerHTML = data.tickets.length
          ? data.tickets
              .map(
                (t) => `
          <div class="card">
            <div class="row-between">
              <div>
                <strong>${esc(t.subject)}</strong>
                <span class="chip ${esc(t.status)}">${esc(t.status)}</span>
                <span class="chip">${esc(t.category)}</span>
              </div>
              <span class="tiny muted">${esc(fmtDate(t.created))}</span>
            </div>
            <p class="tiny muted">${esc(t.userName)} · ${esc(t.userEmail || t.userPhone || "")}</p>
            <p>${esc(t.body)}</p>
            ${t.adminReply ? `<div class="banner">Previous reply: ${esc(t.adminReply)}</div>` : ""}
            <form data-ticket-form="${esc(t.id)}">
              <textarea name="reply" placeholder="Reply to user inbox…">${esc(t.adminReply || "")}</textarea>
              <div class="btn-group">
                <select name="status" style="max-width:180px">
                  <option value="resolved" ${t.status === "resolved" ? "selected" : ""}>resolved</option>
                  <option value="in_progress" ${t.status === "in_progress" ? "selected" : ""}>in_progress</option>
                  <option value="closed" ${t.status === "closed" ? "selected" : ""}>closed</option>
                  <option value="open" ${t.status === "open" ? "selected" : ""}>open</option>
                </select>
                <button type="submit" class="btn primary">Send Reply</button>
              </div>
            </form>
          </div>`,
              )
              .join("")
          : `<div class="card muted">No support tickets submitted yet.</div>`;
        content.querySelectorAll("[data-ticket-form]").forEach((form) =>
          form.addEventListener("submit", async (e) => {
            e.preventDefault();
            const fd = new FormData(form);
            try {
              await api(`/api/admin/tickets/${form.dataset.ticketForm}/reply`, {
                method: "POST",
                body: { reply: fd.get("reply"), status: fd.get("status") },
              });
              toast("Reply sent to user inbox.");
              await renderTab("tickets");
            } catch (err) {
              toast(err.message, true);
            }
          }),
        );
      } else if (tab === "db") {
        await renderDbTable("users");
      }
    } catch (err) {
      content.innerHTML = `<div class="banner err">${esc(err.message)}</div>`;
    }
  }

  async function renderUsersTable(query) {
    const content = $("content");
    const data = await api(`/api/admin/users?q=${encodeURIComponent(query)}`);
    content.innerHTML = `
      <div class="card">
        <div class="search-bar">
          <input id="user-search" type="text" placeholder="Search name, email, or phone…" value="${esc(query)}" />
          <button id="user-search-btn" class="btn subtle">Search</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>User</th><th>Contact</th><th>Role / Guide</th><th>Profile</th><th>Actions</th></tr></thead>
            <tbody>
              ${data.users.map((u) => `<tr>
                <td><strong>${esc(u.name)}</strong><br><span class="tiny muted">${esc(u.id.slice(0, 8))}</span></td>
                <td class="tiny">
                  ${u.email ? `${esc(u.email)} ${u.emailVerified ? "✅" : ""}` : "—"}<br>
                  ${u.phone ? `${esc(u.phone)} ${u.phoneVerified ? "✅" : ""}` : "—"}
                </td>
                <td><span class="chip">${esc(u.role)}</span>${u.verificationStatus !== "none" ? ` <span class="chip ${esc(u.verificationStatus)}">${esc(u.verificationStatus)}</span>` : ""}</td>
                <td class="tiny muted">${esc(u.dob || "—")}<br>${esc(u.gender || "—")}</td>
                <td class="btn-group">
                  <button class="btn subtle" data-edit='${esc(JSON.stringify({ id: u.id, name: u.name, role: u.role, verificationStatus: u.verificationStatus, emailVerified: u.emailVerified, phoneVerified: u.phoneVerified }))}'>Edit</button>
                  <button class="btn danger" data-del="${esc(u.id)}" data-name="${esc(u.name)}">Delete</button>
                </td>
              </tr>`).join("") || `<tr><td colspan="5" class="muted">No users found.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>`;
    $("user-search-btn").addEventListener("click", () =>
      void renderUsersTable($("user-search").value.trim()),
    );
    $("user-search").addEventListener("keydown", (e) => {
      if (e.key === "Enter") void renderUsersTable($("user-search").value.trim());
    });
    content.querySelectorAll("[data-edit]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const u = JSON.parse(btn.dataset.edit);
        $("edit-uid").value = u.id;
        $("edit-name").value = u.name;
        $("edit-role").value = u.role;
        $("edit-vstatus").value = u.verificationStatus || "none";
        $("edit-email-ver").checked = Boolean(u.emailVerified);
        $("edit-phone-ver").checked = Boolean(u.phoneVerified);
        $("edit-user-modal").classList.remove("hidden");
      }),
    );
    content.querySelectorAll("[data-del]").forEach((btn) =>
      btn.addEventListener("click", () => {
        openHeavyConfirm({
          title: `Delete Account: ${btn.dataset.name}`,
          warning: `Permanently delete user ${btn.dataset.name} (${btn.dataset.del}).`,
          execute: async (creds) => {
            await api(`/api/admin/users/${btn.dataset.del}`, {
              method: "DELETE",
              body: creds,
            });
            toast("Account deleted and audited.");
          },
        });
      }),
    );
  }

  async function renderDbTable(table) {
    const content = $("content");
    const data = await api(`/api/admin/db/${table}`);
    const cols = data.rows.length ? Object.keys(data.rows[0]) : [];
    content.innerHTML = `
      <div class="card">
        <div class="row-between">
          <div class="btn-group">
            ${data.availableTables
              .map(
                (t) =>
                  `<button class="btn ${t === table ? "primary" : "subtle"}" data-db-table="${esc(t)}">${esc(t)}</button>`,
              )
              .join("")}
          </div>
          <span class="tiny muted">${data.rows.length} rows</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead>
            <tbody>
              ${data.rows
                .map(
                  (r) =>
                    `<tr>${cols
                      .map((c) => `<td class="tiny">${esc(r[c])}</td>`)
                      .join("")}</tr>`,
                )
                .join("") || `<tr><td class="muted">Table is empty.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>`;
    content.querySelectorAll("[data-db-table]").forEach((btn) =>
      btn.addEventListener("click", () => void renderDbTable(btn.dataset.dbTable)),
    );
  }

  function kpi(value, label) {
    return `<div class="kpi"><div class="val">${esc(value)}</div><div class="lbl">${esc(label)}</div></div>`;
  }

  function toggleBadge(id, count) {
    const el = $(id);
    if (!el) return;
    if (count > 0) {
      el.textContent = String(count);
      el.classList.remove("hidden");
    } else {
      el.classList.add("hidden");
    }
  }

  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => void renderTab(btn.dataset.tab));
  });
  $("refresh-btn").addEventListener("click", () => void renderTab(currentTab));
  const doLogout = async () => {
    await api("/api/admin/logout", { method: "POST" }).catch(() => {});
    token = "";
    activeAdmin = null;
    sessionStorage.removeItem(STORE_KEY);
    showLogin();
  };
  $("logout-btn").addEventListener("click", () => void doLogout());
  $("setup-logout").addEventListener("click", () => void doLogout());

  $("login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("login-btn").disabled = true;
    $("login-btn").textContent = "Signing in…";
    $("login-status-banner").classList.add("hidden");
    try {
      const data = await api("/api/admin/login", {
        method: "POST",
        body: {
          username: $("admin-username").value.trim(),
          password: $("admin-pass").value,
        },
      });
      token = data.token;
      sessionStorage.setItem(STORE_KEY, token);
      $("admin-pass").value = "";
      if (data.admin?.mustCreateAdmin) showSetup();
      else showApp(data.admin);
    } catch (err) {
      $("login-status-banner").textContent = err.message;
      $("login-status-banner").className = "banner err";
    } finally {
      $("login-btn").disabled = false;
      $("login-btn").textContent = "Sign in to Admin";
    }
  });

  $("setup-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("setup-btn").disabled = true;
    $("setup-error").classList.add("hidden");
    try {
      const res = await api("/api/admin/setup-first", {
        method: "POST",
        body: {
          username: $("setup-username").value.trim(),
          email: $("setup-email").value.trim(),
          phone: $("setup-phone").value.trim(),
          password: $("setup-pass").value,
        },
      });
      toast("Your real Admin account is active. Default ADMIN_USER has been permanently removed.");
      showApp(res.admin);
    } catch (err) {
      $("setup-error").textContent = err.message;
      $("setup-error").classList.remove("hidden");
    } finally {
      $("setup-btn").disabled = false;
    }
  });

  api("/api/admin/status")
    .then(async (s) => {
      if (s.needsFirstAdminSetup) {
        $("login-status-banner").textContent =
          "First-time setup active: sign in with ADMIN_USER / ADMIN_PASS to create your real admin account.";
        $("login-status-banner").className = "banner warn";
      }
      if (token) {
        try {
          const me = await api("/api/admin/me");
          if (me.admin?.mustCreateAdmin) showSetup();
          else showApp(me.admin);
        } catch {
          token = "";
          sessionStorage.removeItem(STORE_KEY);
          showLogin();
        }
      } else {
        showLogin();
      }
    })
    .catch(() => showLogin());
})();
