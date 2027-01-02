(() => {
  const STORE_KEY = "moxie.admin.token";
  const LOCK_ENABLED_KEY = "moxie.admin.lock.enabled";
  const LOCK_HASH_KEY = "moxie.admin.lock.pinhash";
  const LOCK_BIO_KEY = "moxie.admin.lock.bio";
  const LOCK_TIMEOUT_KEY = "moxie.admin.lock.timeout";
  const LOCK_TIMEOUTS = [
    { ms: 0, label: "Never (fresh launch)" },
    { ms: 30000, label: "After 30 sec" },
    { ms: 60000, label: "After 1 min" },
    { ms: 300000, label: "After 5 min" },
    { ms: 900000, label: "After 15 min" },
  ];

  let token = sessionStorage.getItem(STORE_KEY) || "";
  let currentTab = "overview";
  let activeAdmin = null;
  let pendingAction = null;
  let lastOverview = null;
  let guideFilter = "all";
  let guideQuery = "";
  let reportsChartMode = "community";
  let lockPinDraft = "";
  let isAppLocked = false;
  let hiddenAt = null;
  let notifPollTimer = null;
  let seenAdminNotifIds = new Set();
  let firstAdminNotifLoad = true;
  let guideChatTimer = null;
  let guideChatPendingAtt = null;
  let cropState = { img: null, zoom: 1, ox: 0, oy: 0, dragging: false, lx: 0, ly: 0 };

  const AVATAR_PRESETS = [
    { id: "preset:sage", label: "Leaf", bg: "#DCE2C1", fg: "#5C683B", svg: '<path d="M19 5C12 5 6 9 6 17c8 0 13-5 13-12ZM6 17c2-4 5-7 9-9" stroke="#5C683B" stroke-width="2" stroke-linecap="round" fill="none"/>' },
    { id: "preset:sun", label: "Sun", bg: "#F8E6B3", fg: "#B9721B", svg: '<circle cx="12" cy="12" r="4.5" fill="#B9721B"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8" stroke="#B9721B" stroke-width="2" stroke-linecap="round"/>' },
    { id: "preset:moon", label: "Moon", bg: "#2E323C", fg: "#F5E29C", svg: '<path d="M18.5 14.5A7 7 0 0 1 9.5 5.5a7 7 0 1 0 9 9Z" fill="#F5E29C"/>' },
    { id: "preset:clay", label: "Bloom", bg: "#F2D7CD", fg: "#A34F37", svg: '<circle cx="12" cy="12" r="6" fill="#A34F37" opacity="0.28"/><circle cx="12" cy="12" r="3.4" fill="#A34F37"/>' },
    { id: "preset:wave", label: "Calm", bg: "#D4E1E3", fg: "#466E78", svg: '<path d="M3 13c2.5-3 5-3 7.5 0s5 3 7.5 0 2.5-1.5 3-1" stroke="#466E78" stroke-width="2.2" stroke-linecap="round" fill="none"/>' },
    { id: "preset:plum", label: "Dusk", bg: "#E7DCE6", fg: "#72526B", svg: '<path d="M12 4l2.1 5.9L20 12l-5.9 2.1L12 20l-2.1-5.9L4 12l5.9-2.1Z" fill="#72526B"/>' },
  ];
  const INITIAL_GRADIENTS = [
    ["#1E263B", "#303D59", "#DCE3EF"],
    ["#3C566C", "#526F88", "#EDF4FA"],
    ["#5E6E3F", "#768752", "#FBF7E4"],
    ["#9E4E3B", "#B9644E", "#FFF4E8"],
    ["#5E4158", "#77556F", "#F8ECF5"],
    ["#CBD7E5", "#DEE7F2", "#1E2D42"],
  ];
  const GENDER_OPTIONS = [
    { id: "prefer_not_to_say", label: "Prefer not to say" },
    { id: "female", label: "Female" },
    { id: "male", label: "Male" },
    { id: "non_binary", label: "Non-binary" },
    { id: "other", label: "Other" },
  ];
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function pickGrad(name) {
    let h = 0;
    const s = String(name || "A").trim().toLowerCase();
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return INITIAL_GRADIENTS[h % INITIAL_GRADIENTS.length];
  }

  function renderAvatarInner(name, avatarUrl, sizePx = 38) {
    if (typeof avatarUrl === "string" && /^data:image\/(png|jpeg|jpg|webp);base64,/i.test(avatarUrl)) {
      return `<img src="${esc(avatarUrl)}" alt="${esc(name || "Admin")}" style="width:100%;height:100%;object-fit:cover;display:block;border-radius:999px" />`;
    }
    const preset = AVATAR_PRESETS.find((p) => p.id === avatarUrl);
    if (preset) {
      return `<span style="width:100%;height:100%;display:inline-flex;align-items:center;justify-content:center;background:${preset.bg};border-radius:999px"><svg width="${Math.round(sizePx * 0.62)}" height="${Math.round(sizePx * 0.62)}" viewBox="0 0 24 24">${preset.svg}</svg></span>`;
    }
    const [c1, c2, fg] = pickGrad(name);
    const ch = (String(name || "A").trim()[0] || "A").toUpperCase();
    return `<span style="width:100%;height:100%;display:inline-flex;align-items:center;justify-content:center;background:linear-gradient(135deg,${c1},${c2});color:${fg};font-weight:800;font-size:${Math.max(13, Math.round(sizePx * 0.44))}px;border-radius:999px">${esc(ch)}</span>`;
  }

  function biometricStatus() {
    try {
      if (typeof window.MoxieAdminNative?.getBiometricStatus === "function") {
        return String(window.MoxieAdminNative.getBiometricStatus());
      }
      if (window.MoxieAdminNative?.hasFingerprint?.()) return "ready";
      return "unavailable";
    } catch {
      return "unavailable";
    }
  }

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

  async function sha256Hex(str) {
    if (window.crypto?.subtle) {
      const buf = await window.crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(`moxie-admin-lock:${str}`),
      );
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    }
    return `fallback:${str}`;
  }

  function hasNativeFingerprint() {
    try {
      return Boolean(window.MoxieAdminNative?.hasFingerprint?.());
    } catch {
      return false;
    }
  }

  function lockEnabled() {
    return (
      localStorage.getItem(LOCK_ENABLED_KEY) === "1" &&
      Boolean(localStorage.getItem(LOCK_HASH_KEY))
    );
  }
  function lockTimeoutMs() {
    const raw = localStorage.getItem(LOCK_TIMEOUT_KEY);
    const n = raw !== null ? Number(raw) : 60000;
    return Number.isFinite(n) && n >= 0 ? n : 60000;
  }
  function lockBioEnabled() {
    return localStorage.getItem(LOCK_BIO_KEY) !== "0" && hasNativeFingerprint();
  }

  function updateLockDots(isErr = false) {
    const dots = document.querySelectorAll("#lock-dots .lock-dot");
    dots.forEach((d, i) => {
      d.classList.toggle("filled", i < lockPinDraft.length);
      d.classList.toggle("err", isErr);
    });
  }

  function showLockScreen() {
    isAppLocked = true;
    lockPinDraft = "";
    updateLockDots(false);
    $("lock-error").classList.add("hidden");
    $("login-view").classList.add("hidden");
    $("setup-view").classList.add("hidden");
    $("change-pass-view").classList.add("hidden");
    $("app-view").classList.add("hidden");
    $("admin-lock-view").classList.remove("hidden");
    const bioBtn = $("lock-bio-btn");
    if (bioBtn) bioBtn.disabled = !lockBioEnabled();
    if (lockBioEnabled()) {
      try {
        window.MoxieAdminNative.promptFingerprint();
      } catch {}
    }
  }

  window.__moxieAdminBioResult = (ok, msg) => {
    if (ok && isAppLocked) {
      unlockToPreviousView();
      return;
    }
    if (!ok && msg && isAppLocked) {
      const el = $("lock-error");
      if (el) {
        el.textContent = String(msg);
        el.classList.remove("hidden");
      }
    }
  };

  window.__moxieAdminOpenTab = (tab) => {
    if (token && !isAppLocked && ["overview", "reports", "guides", "users", "chats", "tickets", "admins", "db", "profile"].includes(tab)) {
      void renderTab(tab);
    }
  };

  function unlockToPreviousView() {
    isAppLocked = false;
    lockPinDraft = "";
    $("admin-lock-view").classList.add("hidden");
    if (activeAdmin) {
      if (activeAdmin.mustCreateAdmin) showSetup();
      else if (activeAdmin.mustChangePassword) showChangePassword(activeAdmin);
      else showApp(activeAdmin);
    } else {
      showLogin();
    }
  }

  async function verifyLockPin(code) {
    const saved = localStorage.getItem(LOCK_HASH_KEY);
    if (!saved) return unlockToPreviousView();
    const cand = await sha256Hex(code);
    if (cand === saved) {
      unlockToPreviousView();
    } else {
      lockPinDraft = "";
      updateLockDots(true);
      $("lock-error").textContent = "Incorrect passcode.";
      $("lock-error").classList.remove("hidden");
      setTimeout(() => updateLockDots(false), 450);
    }
  }

  function pushLockDigit(d) {
    if (!isAppLocked || lockPinDraft.length >= 4) return;
    $("lock-error").classList.add("hidden");
    lockPinDraft += d;
    updateLockDots(false);
    if (lockPinDraft.length === 4) void verifyLockPin(lockPinDraft);
  }

  function moveNavSlider(activeBtn) {
    const nav = $("pill-nav");
    const slider = $("pill-slider");
    if (!nav || !slider || !activeBtn) return;
    const left = activeBtn.offsetLeft;
    const width = activeBtn.offsetWidth;
    slider.style.width = `${width}px`;
    slider.style.transform = `translateX(${left}px)`;
    slider.style.opacity = "1";
    // Smoothly horizontally center the selected tab in the pill bar!
    const targetScroll = Math.max(0, left + width / 2 - nav.clientWidth / 2);
    nav.scrollTo({ left: targetScroll, behavior: "smooth" });
  }

  function showLogin() {
    $("app-view").classList.add("hidden");
    $("setup-view").classList.add("hidden");
    $("change-pass-view").classList.add("hidden");
    $("admin-lock-view").classList.add("hidden");
    $("login-view").classList.remove("hidden");
  }
  function showSetup() {
    $("login-view").classList.add("hidden");
    $("app-view").classList.add("hidden");
    $("change-pass-view").classList.add("hidden");
    $("admin-lock-view").classList.add("hidden");
    $("setup-view").classList.remove("hidden");
  }
  function showChangePassword(admin) {
    activeAdmin = admin;
    $("login-view").classList.add("hidden");
    $("setup-view").classList.add("hidden");
    $("app-view").classList.add("hidden");
    $("admin-lock-view").classList.add("hidden");
    $("change-pass-view").classList.remove("hidden");
  }
  function refreshHeaderAvatar(admin) {
    const el = $("admin-avatar");
    if (!el) return;
    el.innerHTML = renderAvatarInner(admin?.username || "AD", admin?.avatarUrl || null, 38);
    el.title = `${admin?.username || "Admin"} — Profile & Settings`;
  }

  function startAdminNotifPolling() {
    if (notifPollTimer) clearInterval(notifPollTimer);
    try { window.MoxieAdminNative?.requestNotificationPermission?.(); } catch {}
    void pollAdminNotifications();
    notifPollTimer = setInterval(() => {
      if (token && !document.hidden) void pollAdminNotifications();
    }, 12000);
  }

  async function pollAdminNotifications() {
    if (!token) return;
    try {
      const res = await api("/api/admin/notifications");
      const badge = $("badge-notifs");
      if (badge) {
        badge.textContent = res.unreadCount > 99 ? "99+" : String(res.unreadCount || 0);
        badge.classList.toggle("hidden", !res.unreadCount);
      }
      if (firstAdminNotifLoad) {
        res.notifications.forEach((n) => seenAdminNotifIds.add(n.id));
        firstAdminNotifLoad = false;
      } else {
        for (const n of res.notifications) {
          if (!n.isRead && !seenAdminNotifIds.has(n.id)) {
            seenAdminNotifIds.add(n.id);
            if (!res.silent) {
              toast(`${n.title}: ${n.body}`);
              try {
                window.MoxieAdminNative?.showNotification?.(n.title, n.body, n.linkTab || "overview");
              } catch {}
              if (typeof Notification !== "undefined" && Notification.permission === "granted") {
                try { new Notification(n.title, { body: n.body }); } catch {}
              }
            }
          }
        }
      }
    } catch {}
  }

  async function openNotifModal() {
    $("notif-modal").classList.remove("hidden");
    $("notif-list").innerHTML = '<div class="tiny muted" style="padding:18px;text-align:center">Loading alerts…</div>';
    try {
      const res = await api("/api/admin/notifications");
      const badge = $("badge-notifs");
      if (badge) {
        badge.textContent = String(res.unreadCount || 0);
        badge.classList.toggle("hidden", !res.unreadCount);
      }
      if (!res.notifications.length) {
        $("notif-list").innerHTML = '<div class="tiny muted" style="padding:26px;text-align:center">All caught up — no admin alerts yet.</div>';
        return;
      }
      $("notif-list").innerHTML = res.notifications
        .map(
          (n) => `<button type="button" class="notif-item ${n.isRead ? "" : "unread"}" data-nid="${esc(n.id)}" data-ntab="${esc(n.linkTab || "overview")}">
            <div style="flex:1">
              <strong style="font-size:13px;color:#111522">${esc(n.title)}</strong>
              <div class="tiny muted" style="margin-top:3px">${esc(n.body)}</div>
              <div class="tiny muted" style="margin-top:4px;opacity:0.75">${esc(fmtDate(n.created))}</div>
            </div>
            ${n.isRead ? "" : '<span class="notif-unread-pip"></span>'}
          </button>`,
        )
        .join("");
      $("notif-list").querySelectorAll("[data-nid]").forEach((btn) =>
        btn.addEventListener("click", async () => {
          const nid = btn.dataset.nid;
          const ntab = btn.dataset.ntab || "overview";
          await api("/api/admin/notifications/read", { method: "POST", body: { id: nid } }).catch(() => {});
          $("notif-modal").classList.add("hidden");
          void pollAdminNotifications();
          void renderTab(ntab);
        }),
      );
    } catch (err) {
      $("notif-list").innerHTML = `<div class="banner err">${esc(err.message)}</div>`;
    }
  }

  function showApp(admin) {
    activeAdmin = admin;
    $("login-view").classList.add("hidden");
    $("setup-view").classList.add("hidden");
    $("change-pass-view").classList.add("hidden");
    $("admin-lock-view").classList.add("hidden");
    $("app-view").classList.remove("hidden");
    refreshHeaderAvatar(admin);
    startAdminNotifPolling();
    void renderTab(currentTab);
  }

  function exportSummaryCsv() {
    const c = lastOverview?.counts;
    if (!c) {
      toast("Load Overview first to export metrics.", true);
      return;
    }
    const rows = [
      ["Metric", "Value"],
      ...Object.entries(c).map(([k, v]) => [k, String(v)]),
    ];
    const csv = rows.map((r) => r.map((x) => `"${x.replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `moxie-admin-summary-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    toast("Exported summary CSV.");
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
    $("confirm-error").classList.add("hidden");
    $("confirm-submit").disabled = true;
    try {
      await pendingAction({
        confirmPhrase: $("confirm-phrase").value.trim(),
        adminUsername: $("reauth-user").value.trim(),
        adminPassword: $("reauth-pass").value,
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

  function kpiTile(icon, val, label, sub, badge) {
    return `
      <div class="kpi-tile">
        <div class="kpi-top">
          <span class="kpi-ico">${esc(icon)}</span>
          ${badge ? `<span class="kpi-badge">${esc(badge)}</span>` : ""}
        </div>
        <div class="kpi-val">${esc(val)}</div>
        <div>
          <div class="kpi-lbl">${esc(label)}</div>
          <div class="kpi-sub">${esc(sub)}</div>
        </div>
      </div>`;
  }

  function renderCapsuleChart(items) {
    const max = Math.max(1, ...items.map((x) => x.value));
    const peakVal = Math.max(...items.map((x) => x.value));
    return `
      <div class="cap-chart">
        ${items
          .map((item) => {
            const pct = Math.max(14, Math.round((item.value / max) * 100));
            const isPeak = item.value === peakVal && peakVal > 0;
            return `
              <div class="cap-col">
                <div class="cap-val">${isPeak || item.value > 0 ? esc(item.value) : ""}</div>
                <div class="cap-bar ${isPeak ? "peak" : ""}" style="height:${pct}%"></div>
                <div class="cap-lbl">${esc(item.label)}</div>
              </div>`;
          })
          .join("")}
      </div>`;
  }

  function renderArcGauge(pct, subText) {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    const totalTicks = 28;
    const filledTicks = Math.round((clamped / 100) * totalTicks);
    const ticks = Array.from({ length: totalTicks }, (_, i) => {
      const angle = Math.PI + (i / (totalTicks - 1)) * Math.PI;
      const cx = 110;
      const cy = 104;
      const r1 = 68;
      const r2 = 86;
      const x1 = cx + Math.cos(angle) * r1;
      const y1 = cy + Math.sin(angle) * r1;
      const x2 = cx + Math.cos(angle) * r2;
      const y2 = cy + Math.sin(angle) * r2;
      const col = i < filledTicks ? "#1e263b" : "rgba(83,102,132,0.22)";
      return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${col}" stroke-width="5.5" stroke-linecap="round"/>`;
    }).join("");
    return `
      <div class="gauge-wrap">
        <svg width="220" height="122" viewBox="0 0 220 122" aria-label="${clamped}%">
          ${ticks}
          <text x="110" y="92" text-anchor="middle" font-size="30" font-weight="800" fill="#111522">${clamped}%</text>
          <text x="110" y="112" text-anchor="middle" font-size="11" font-weight="600" fill="#536684">${esc(subText)}</text>
        </svg>
      </div>`;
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

  const META = {
    overview: {
      title: "Overview",
      sub: "Live platform snapshot, community rhythm, and recent audit activity",
      primaryLabel: "Review Guides",
      primaryTab: "guides",
    },
    reports: {
      title: "Your Statistics",
      sub: "Community analytics, verification ratios, and exportable snapshots",
      primaryLabel: "Open Moderation",
      primaryTab: "guides",
    },
    guides: {
      title: "Moderation",
      sub: "Every Guide credential is reviewed manually before unlocking Circles",
      primaryLabel: "View Users",
      primaryTab: "users",
    },
    users: {
      title: "Accounts",
      sub: "Search, audit, and update member roles or verification status",
      primaryLabel: "Open Chats",
      primaryTab: "chats",
    },
    chats: {
      title: "Chats & Clear",
      sub: "Monitor room & circle activity, inspect E2EE thread metadata, and clear messages",
      primaryLabel: "Support Tickets",
      primaryTab: "tickets",
    },
    tickets: {
      title: "Support Tickets",
      sub: "Reply directly to member inboxes from Help & Support",
      primaryLabel: "Open Overview",
      primaryTab: "overview",
    },
    admins: {
      title: "Admins",
      sub: "Verify contact channels and manage multi-admin access",
      primaryLabel: "Database",
      primaryTab: "db",
    },
    db: {
      title: "Database",
      sub: "Read-only table inspector across live SQLite / Turso collections",
      primaryLabel: "Overview",
      primaryTab: "overview",
    },
    profile: {
      title: "Profile & Security",
      sub: "Manage your admin account, email verification, password, and App Lock",
      primaryLabel: "Overview",
      primaryTab: "overview",
    },
  };

  async function renderTab(tab) {
    currentTab = tab;
    let activeBtn = null;
    document.querySelectorAll(".nav-pill").forEach((btn) => {
      const isAct = btn.dataset.tab === tab;
      btn.classList.toggle("active", isAct);
      if (isAct) activeBtn = btn;
    });
    if (activeBtn) {
      requestAnimationFrame(() => moveNavSlider(activeBtn));
    }
    const m = META[tab] || META.overview;
    $("page-title").textContent = m.title;
    $("page-subtitle").textContent = m.sub;
    const pBtn = $("hero-primary-btn");
    pBtn.textContent = m.primaryLabel;
    pBtn.onclick = () => void renderTab(m.primaryTab);

    const content = $("content");
    content.className = "fade-view";
    content.innerHTML =
      tab === "overview" || tab === "reports"
        ? `<div class="skel-grid">${'<div class="skel kpi-s"></div>'.repeat(4)}</div><div class="skel chart-s"></div>`
        : tab === "guides"
          ? `<div class="skel-grid">${'<div class="skel card-s"></div>'.repeat(4)}</div>`
          : `${'<div class="skel row-s"></div>'.repeat(5)}`;

    try {
      if (tab === "overview") {
        const data = await api("/api/admin/overview");
        lastOverview = data;
        $("storage-label").textContent = String(data.storage || "DB").toUpperCase();
        const c = data.counts;
        toggleBadge("badge-guides", c.pendingGuides);
        toggleBadge("badge-tickets", c.openTickets);
        const guideTotal = c.verifiedGuides + c.pendingGuides;
        const verPct = guideTotal > 0 ? (c.verifiedGuides / guideTotal) * 100 : 100;

        content.innerHTML = `
          <div class="kpi-row">
            ${kpiTile("👥", c.users, "Total Users", "Registered Moxie accounts", "LIVE")}
            ${kpiTile("🛡", c.pendingGuides, "Pending Guides", "Awaiting credential review", c.pendingGuides > 0 ? "ACTION" : "CLEAR")}
            ${kpiTile("💬", c.messages, "Total Messages", "Rooms, Circles & E2EE threads", `${c.circles} circles`)}
            ${kpiTile("✉", c.openTickets, "Open Support", "Tickets needing a reply", c.openTickets > 0 ? "OPEN" : "DONE")}
          </div>

          <div class="split-2">
            <div class="ice-card" style="margin-bottom:0">
              <div class="row-between">
                <div>
                  <h3 style="font-size:17px">Activity Overview</h3>
                  <p class="tiny muted" style="margin:2px 0 0">Live entity totals across Moxie</p>
                </div>
                <span class="chip dark-pill">Live Snapshot</span>
              </div>
              ${renderCapsuleChart([
                { label: "Users", value: c.users },
                { label: "Guides", value: c.verifiedGuides },
                { label: "Pending", value: c.pendingGuides },
                { label: "Circles", value: c.circles },
                { label: "Rooms", value: c.rooms },
                { label: "Peers", value: c.connections },
                { label: "Msgs", value: c.messages },
                { label: "Reports", value: c.reports },
              ])}
            </div>

            <div class="ice-card" style="margin-bottom:0">
              <h3 style="font-size:17px">Guide Verification</h3>
              <p class="tiny muted" style="margin:2px 0 0">Verified vs pending specialist ratio</p>
              ${renderArcGauge(verPct, "Verified Guides")}
              <div class="mini-stat-row">
                <div class="mini-tile"><strong>${esc(c.verifiedGuides)}</strong><span>Verified</span></div>
                <div class="mini-tile"><strong>${esc(c.pendingGuides)}</strong><span>Pending</span></div>
                <div class="mini-tile"><strong>${esc(c.reports)}</strong><span>Reports</span></div>
              </div>
            </div>
          </div>

          <div class="ice-card">
            <div class="row-between">
              <h3 style="font-size:17px">Recent Admin Audit Log</h3>
              <span class="chip">${data.recentLogs.length} entries</span>
            </div>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Time</th><th>Admin</th><th>Action</th><th>Target</th><th>Detail</th></tr></thead>
                <tbody>
                  ${data.recentLogs
                    .map(
                      (l) => `<tr>
                    <td class="tiny">${esc(fmtDate(l.created))}</td>
                    <td><strong>${esc(l.admin_email)}</strong></td>
                    <td><span class="chip">${esc(l.action)}</span></td>
                    <td class="tiny">${esc(l.target_type)}:${esc(String(l.target_id).slice(0, 12))}</td>
                    <td class="tiny muted">${esc(l.detail)}</td>
                  </tr>`,
                    )
                    .join("") || `<tr><td colspan="5" class="muted">No audit entries yet.</td></tr>`}
                </tbody>
              </table>
            </div>
          </div>`;
      } else if (tab === "reports") {
        const data = lastOverview || (await api("/api/admin/overview"));
        lastOverview = data;
        const c = data.counts;
        const guideTotal = c.verifiedGuides + c.pendingGuides;
        const verPct = guideTotal > 0 ? Math.round((c.verifiedGuides / guideTotal) * 100) : 100;
        const chartSets = {
          community: [
            { label: "Circles", value: c.circles },
            { label: "Rooms", value: c.rooms },
            { label: "Peers", value: c.connections },
            { label: "Msgs", value: c.messages },
          ],
          safety: [
            { label: "Reports", value: c.reports },
            { label: "Tickets", value: c.openTickets },
            { label: "Pending", value: c.pendingGuides },
            { label: "Verified", value: c.verifiedGuides },
          ],
          accounts: [
            { label: "Users", value: c.users },
            { label: "Guides", value: c.verifiedGuides },
            { label: "Pending", value: c.pendingGuides },
            { label: "Audit", value: data.recentLogs.length },
          ],
        };

        content.innerHTML = `
          <div class="split-3">
            <div class="ice-card" style="margin-bottom:0">
              <div class="spot-head">
                <div class="spot-square">${esc((activeAdmin?.username || "AD").slice(0, 2).toUpperCase())}</div>
                <div>
                  <h3 style="font-size:17px">${esc(activeAdmin?.username || "Admin")}</h3>
                  <span class="chip">Operator</span>
                </div>
              </div>
              <div class="spot-row"><span class="muted">Storage Engine</span><strong>${esc(String(data.storage).toUpperCase())}</strong></div>
              <div class="spot-row"><span class="muted">Email Verified</span><strong>${activeAdmin?.emailVerified ? "Yes" : "Pending"}</strong></div>
              <div class="spot-row" style="border-bottom:0"><span class="muted">Audit Entries</span><strong>${esc(data.recentLogs.length)}</strong></div>
            </div>

            <div class="stack-col">
              <div class="ice-card" style="margin-bottom:0">
                <div class="row-between">
                  <h3 style="font-size:15.5px">Performance</h3>
                  <span class="chip verified">${verPct}%</span>
                </div>
                ${renderArcGauge(verPct, "Verification Rate")}
              </div>
              <div class="dark-contrast-card">
                <div class="row-between">
                  <h3 style="font-size:22px;color:#f4f7fc">Your<br>Reports</h3>
                  <span class="chip glass" style="background:rgba(220,227,239,0.14);color:#dce3ef">CSV</span>
                </div>
                <p class="tiny" style="color:rgba(220,227,239,0.7);margin:8px 0 14px">Export current Moxie platform counts anytime.</p>
                <div class="btn-group">
                  <button class="icon-circle light" id="rep-dl" title="Download CSV">↓</button>
                  <button class="icon-circle" id="rep-refresh" title="Refresh">↻</button>
                </div>
              </div>
            </div>

            <div class="ice-card" style="margin-bottom:0">
              <div class="row-between" style="margin-bottom:6px">
                <h3 style="font-size:17px">Analytics</h3>
                <div class="btn-group">
                  ${["community", "safety", "accounts"]
                    .map(
                      (k) =>
                        `<button class="btn ${reportsChartMode === k ? "dark-sm" : "ghost-dark"}" data-rep-mode="${k}">${k[0].toUpperCase() + k.slice(1)}</button>`,
                    )
                    .join("")}
                </div>
              </div>
              ${renderCapsuleChart(chartSets[reportsChartMode] || chartSets.community)}
            </div>
          </div>

          <div class="strip-5">
            <div class="strip-item"><strong>${esc(c.users)}</strong><span>Total users</span></div>
            <div class="strip-item"><strong>${esc(c.circles)}</strong><span>Guide circles</span></div>
            <div class="strip-item"><strong>${esc(c.rooms)}</strong><span>Active rooms</span></div>
            <div class="strip-item"><strong>${esc(c.connections)}</strong><span>Peer links</span></div>
            <div class="strip-item"><strong>${esc(c.messages)}</strong><span>Messages stored</span></div>
          </div>`;

        $("rep-dl").addEventListener("click", exportSummaryCsv);
        $("rep-refresh").addEventListener("click", async () => {
          lastOverview = null;
          await renderTab("reports");
        });
        content.querySelectorAll("[data-rep-mode]").forEach((btn) =>
          btn.addEventListener("click", () => {
            reportsChartMode = btn.dataset.repMode;
            void renderTab("reports");
          }),
        );
      } else if (tab === "guides") {
        const data = await api("/api/admin/guides");
        const pendingCount = data.applications.filter((a) => a.status === "pending").length;
        toggleBadge("badge-guides", pendingCount);
        const filtered = data.applications.filter((a) => {
          const matchStatus = guideFilter === "all" || a.status === guideFilter;
          const q = guideQuery.toLowerCase();
          const matchQ =
            !q ||
            `${a.fullName} ${a.specialty} ${a.licenseNumber} ${a.email || ""}`
              .toLowerCase()
              .includes(q);
          return matchStatus && matchQ;
        });

        content.innerHTML = `
          <div class="filter-bar">
            <input id="mod-search" class="filter-search" type="text" placeholder="Search name, specialty, or license…" value="${esc(guideQuery)}" />
            <div class="filter-pills">
              ${["all", "pending", "verified", "rejected"]
                .map(
                  (st) =>
                    `<button class="f-pill ${guideFilter === st ? "active" : ""}" data-mod-filter="${st}">${st[0].toUpperCase() + st.slice(1)}</button>`,
                )
                .join("")}
            </div>
          </div>

          <div class="mod-grid">
            ${
              filtered.length
                ? filtered
                    .map(
                      (a) => `
                <article class="mod-card">
                  <button class="mod-preview" data-view-doc="${esc(a.userId)}" data-doc-name="${esc(a.docName)}" data-doc-mime="${esc(a.docMime)}">
                    <div class="mod-preview-top">
                      <span class="chip ${esc(a.status)}">${esc(a.status)}</span>
                      <span class="chip dark-pill">${(a.docMime || "").includes("pdf") ? "PDF" : "IMG"}</span>
                    </div>
                    <span style="font-size:26px">📄</span>
                    <span class="tiny" style="color:#dce3ef;font-weight:700">Inspect ${esc((a.docName || "Document").slice(0, 22))}</span>
                  </button>
                  <div class="mod-body">
                    <div class="mod-title">${esc(a.fullName)}</div>
                    <div class="tiny" style="color:#303d59;font-weight:700">${esc(a.specialty)}</div>
                    <div class="tiny muted">ID: ${esc(a.licenseNumber)}</div>
                    <div class="tiny muted">${esc(a.email || "No email")}</div>
                    ${a.adminNote ? `<div class="tiny" style="color:#7b273c">${esc(a.adminNote)}</div>` : ""}
                  </div>
                  <div class="mod-contact-row">
                    <button class="btn ghost-dark" data-email-guide="${esc(a.userId)}" data-name="${esc(a.fullName)}" data-email="${esc(a.email || "")}" ${a.email ? "" : "disabled"}>✉ Email</button>
                    <button class="btn ghost-dark" data-chat-guide="${esc(a.userId)}" data-name="${esc(a.fullName)}" data-email="${esc(a.email || "")}">💬 Chat / Docs</button>
                  </div>
                  <div class="mod-actions">
                    ${
                      a.status !== "rejected"
                        ? `<button class="btn ghost-dark" data-reject="${esc(a.userId)}" data-name="${esc(a.fullName)}">Decline</button>`
                        : `<span></span>`
                    }
                    ${
                      a.status !== "verified"
                        ? `<button class="btn dark-sm" data-approve="${esc(a.userId)}" data-name="${esc(a.fullName)}">✓ Approve</button>`
                        : `<span class="chip verified" style="text-align:center;padding:8px">Verified</span>`
                    }
                  </div>
                </article>`,
                    )
                    .join("")
                : `<div class="ice-card" style="grid-column:1/-1;text-align:center"><p class="muted">No Guide applications match this filter.</p></div>`
            }
          </div>`;

        $("mod-search").addEventListener("input", (e) => {
          const val = e.target.value;
          const pos = e.target.selectionStart ?? val.length;
          guideQuery = val;
          void renderTab("guides").then(() => {
            const inp = $("mod-search");
            if (inp) {
              inp.focus();
              try {
                inp.setSelectionRange(pos, pos);
              } catch {}
            }
          });
        });
        content.querySelectorAll("[data-mod-filter]").forEach((btn) =>
          btn.addEventListener("click", () => {
            guideFilter = btn.dataset.modFilter;
            void renderTab("guides");
          }),
        );
        content.querySelectorAll("[data-view-doc]").forEach((btn) =>
          btn.addEventListener("click", () =>
            void viewGuideDoc(btn.dataset.viewDoc, btn.dataset.docName, btn.dataset.docMime),
          ),
        );
        content.querySelectorAll("[data-email-guide]").forEach((btn) =>
          btn.addEventListener("click", () => {
            $("ge-uid").value = btn.dataset.emailGuide;
            $("ge-title").textContent = `Email ${btn.dataset.name}`;
            $("ge-recipient").textContent = `To: ${btn.dataset.email}`;
            $("ge-subject").value = `Moxie Guide Verification — ${btn.dataset.name}`;
            $("ge-body").value = "";
            $("guide-email-modal").classList.remove("hidden");
          }),
        );
        content.querySelectorAll("[data-chat-guide]").forEach((btn) =>
          btn.addEventListener("click", () => void openGuideChat(btn.dataset.chatGuide, btn.dataset.name, btn.dataset.email)),
        );
        content.querySelectorAll("[data-approve]").forEach((btn) =>
          btn.addEventListener("click", () => {
            openHeavyConfirm({
              title: `Approve Guide: ${btn.dataset.name}`,
              warning: "This unlocks creating Circles and posting Guidance, videos, and pictures.",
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
            const note = prompt(
              "Optional reason shown to the applicant:",
              "Please upload a clearer certification photo or valid registration number.",
            );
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
      } else if (tab === "admins") {
        const [meRes, listRes] = await Promise.all([
          api("/api/admin/me"),
          api("/api/admin/admins"),
        ]);
        activeAdmin = meRes.admin;
        const canAdd = Boolean(listRes.canAddAdmins);
        content.innerHTML = `
          <div class="ice-card">
            <h3>Your Admin Verification (${esc(activeAdmin.username)})</h3>
            <p class="tiny muted">Verify your admin email address with a 6-digit OTP via Brevo.</p>
            <div class="table-wrap">
              <table>
                <tbody>
                  <tr>
                    <td><strong>Email:</strong> ${esc(activeAdmin.email || "—")}</td>
                    <td>${activeAdmin.emailVerified ? '<span class="chip verified">Verified</span>' : '<button class="btn ghost-dark" id="adm-ver-email">Send Email OTP</button>'}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div id="adm-otp-box" class="hidden" style="margin-top:12px">
              <form id="adm-otp-form" style="max-width:340px">
                <label>Enter 6-digit email verification code</label>
                <input id="adm-otp-code" type="text" maxlength="6" required />
                <button type="submit" class="btn dark">Verify</button>
              </form>
            </div>
          </div>

          <div class="${canAdd ? "split-2" : ""}">
            <div class="ice-card" style="margin-bottom:0">
              <h3>All Admin Accounts (${listRes.admins.length})</h3>
              <div class="table-wrap">
                <table>
                  <thead><tr><th>Username</th><th>Email</th><th>Status</th><th>Action</th></tr></thead>
                  <tbody>
                    ${listRes.admins
                      .map(
                        (a) => `<tr>
                      <td><strong>${esc(a.username)}</strong> ${a.id === activeAdmin.id ? '<span class="chip dark-pill">You</span>' : ""}</td>
                      <td class="tiny">${esc(a.email || "—")} ${a.emailVerified ? "✅" : ""}</td>
                      <td class="tiny">${a.mustChangePassword ? '<span class="chip pending">Temp password</span>' : '<span class="chip verified">Active</span>'}</td>
                      <td>${canAdd && listRes.admins.length > 1 && a.id !== activeAdmin.id ? `<button class="btn danger" data-del-admin="${esc(a.id)}" data-uname="${esc(a.username)}">Remove</button>` : '<span class="tiny muted">—</span>'}</td>
                    </tr>`,
                      )
                      .join("")}
                  </tbody>
                </table>
              </div>
            </div>

            ${
              canAdd
                ? `<div class="ice-card" style="margin-bottom:0">
                    <h3>Add Another Admin Account</h3>
                    <p class="tiny muted" style="margin:4px 0 10px">Enter the new admin's username and email. They sign in initially with the default admin password and must set their own password on first login.</p>
                    <form id="new-admin-form">
                      <label>Username</label>
                      <input name="username" type="text" required placeholder="e.g., support_lead" />
                      <label>Email</label>
                      <input name="email" type="email" required placeholder="lead@domain.com" />
                      <button type="submit" class="btn dark">Continue to Confirmation</button>
                    </form>
                  </div>`
                : ""
            }
          </div>`;

        if ($("adm-ver-email")) {
          $("adm-ver-email").addEventListener("click", async () => {
            try {
              const res = await api("/api/admin/me/verify/send", {
                method: "POST",
                body: { channel: "email" },
              });
              $("adm-otp-box").classList.remove("hidden");
              toast(
                res.delivered
                  ? "Verification code sent to your email."
                  : res.devCode
                    ? `Dev code (email): ${res.devCode}`
                    : `Sender status: ${res.reason || "missing email provider env"}.`,
              );
            } catch (err) {
              toast(err.message, true);
            }
          });
        }
        $("adm-otp-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          try {
            await api("/api/admin/me/verify/confirm", {
              method: "POST",
              body: { channel: "email", code: $("adm-otp-code").value.trim() },
            });
            toast("Admin email verified!");
            await renderTab("admins");
          } catch (err) {
            toast(err.message, true);
          }
        });
        if ($("new-admin-form")) {
          $("new-admin-form").addEventListener("submit", (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const payload = {
              username: fd.get("username"),
              email: fd.get("email"),
            };
            openHeavyConfirm({
              title: `Create Admin: ${payload.username}`,
              warning: `Grant admin access to "${payload.username}" (${payload.email}). Their initial password will be the default admin password and they will change it on first login.`,
              execute: async (creds) => {
                await api("/api/admin/admins", {
                  method: "POST",
                  body: { ...payload, ...creds },
                });
                toast(`Admin "${payload.username}" created.`);
              },
            });
          });
        }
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
      } else if (tab === "users") {
        await renderUsersTable("");
      } else if (tab === "chats") {
        const data = await api("/api/admin/chats");
        content.innerHTML = `
          <div class="ice-card">
            <div class="row-between">
              <h3>Bulk Clear Controls</h3>
              <div class="btn-group">
                <button class="btn danger" data-clear="rooms">Clear Rooms</button>
                <button class="btn danger" data-clear="circles">Clear Circles</button>
                <button class="btn danger" data-clear="peers">Clear Peer Chats</button>
                <button class="btn danger" data-clear="all">Clear ALL Chats</button>
              </div>
            </div>
          </div>

          <div class="ice-card">
            <h3>1-on-1 Peer Threads <span class="chip e2ee">🔒 E2EE — metadata only</span></h3>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Participants</th><th>Status</th><th>Messages</th><th>Action</th></tr></thead>
                <tbody>
                  ${data.peerThreads
                    .map(
                      (t) => `<tr>
                    <td>${esc(t.sender_name)} ↔ ${esc(t.recipient_name)}</td>
                    <td><span class="chip">${esc(t.status)}</span></td>
                    <td>${esc(t.message_count)} (${esc(t.encrypted_count)} encrypted)</td>
                    <td><button class="btn danger" data-clear="connection" data-id="${esc(t.id)}">Clear Thread</button></td>
                  </tr>`,
                    )
                    .join("") || `<tr><td colspan="4" class="muted">No peer threads.</td></tr>`}
                </tbody>
              </table>
            </div>
          </div>

          <div class="split-2">
            <div class="ice-card" style="margin-bottom:0">
              <h3>Mood Rooms (${data.rooms.length})</h3>
              <div class="table-wrap">
                <table>
                  <thead><tr><th>Code</th><th>Room</th><th>Msgs</th><th>Action</th></tr></thead>
                  <tbody>
                    ${data.rooms
                      .map(
                        (r) => `<tr>
                      <td><code>${esc(r.code)}</code></td>
                      <td>${esc(r.name)}</td>
                      <td>${esc(r.message_count)}</td>
                      <td><button class="btn danger" data-clear="room" data-id="${esc(r.id)}">Clear</button></td>
                    </tr>`,
                      )
                      .join("") || `<tr><td colspan="4" class="muted">No active rooms.</td></tr>`}
                  </tbody>
                </table>
              </div>
            </div>

            <div class="ice-card" style="margin-bottom:0">
              <h3>Circles (${data.circles.length})</h3>
              <div class="table-wrap">
                <table>
                  <thead><tr><th>Title</th><th>Mood</th><th>Msgs</th><th>Action</th></tr></thead>
                  <tbody>
                    ${data.circles
                      .map(
                        (c) => `<tr>
                      <td>${esc(c.title)}</td>
                      <td>${esc(c.mood_tag)}</td>
                      <td>${esc(c.message_count)}</td>
                      <td><button class="btn danger" data-clear="circle" data-id="${esc(c.id)}">Clear</button></td>
                    </tr>`,
                      )
                      .join("") || `<tr><td colspan="4" class="muted">No circles.</td></tr>`}
                  </tbody>
                </table>
              </div>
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
          <div class="ice-card">
            <div class="row-between">
              <div>
                <strong>${esc(t.subject)}</strong>
                <span class="chip ${esc(t.status)}">${esc(t.status)}</span>
                <span class="chip">${esc(t.category)}</span>
              </div>
              <span class="tiny muted">${esc(fmtDate(t.created))}</span>
            </div>
            <p class="tiny muted">${esc(t.userName)} · ${esc(t.userEmail || "")}</p>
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
                <button type="submit" class="btn dark-sm">Send Reply</button>
              </div>
            </form>
          </div>`,
              )
              .join("")
          : `<div class="ice-card muted">No support tickets submitted yet.</div>`;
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
      } else if (tab === "profile") {
        const meRes = await api("/api/admin/me");
        activeAdmin = meRes.admin;
        refreshHeaderAvatar(activeAdmin);
        const bioState = biometricStatus();
        const bioAvailable = bioState === "ready";
        const bioHint =
          bioState === "ready"
            ? "Use Android fingerprint on Moxie Admin app"
            : bioState === "not_enrolled"
              ? "No fingerprint enrolled in Android Settings"
              : bioState === "no_hardware"
                ? "No biometric hardware detected"
                : "Available in the Moxie Admin Android app";
        const curTimeout = lockTimeoutMs();
        const curLockOn = lockEnabled();
        let draftAvatar = activeAdmin.avatarUrl || null;
        const dobParts = (activeAdmin.dob || "").split("-");
        const curY = dobParts[0] || "";
        const curM = dobParts[1] || "";
        const curD = dobParts[2] || "";
        let draftGender = activeAdmin.gender || "prefer_not_to_say";
        const nowYear = new Date().getFullYear();
        const yearOpts = Array.from({ length: 90 }, (_, i) => String(nowYear - 13 - i));
        const dayOpts = Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, "0"));

        content.innerHTML = `
          <div class="split-2">
            <div class="ice-card" style="margin-bottom:0">
              <div class="spot-head">
                <div class="spot-square" id="prof-avatar-preview">${renderAvatarInner(activeAdmin.username, draftAvatar, 54)}</div>
                <div>
                  <h3 style="font-size:20px">${esc(activeAdmin.username)}</h3>
                  <div class="tiny muted">${esc(activeAdmin.email || "No email linked")} ${activeAdmin.emailVerified ? '<span class="chip verified">Verified</span>' : '<span class="chip pending">Unverified</span>'}</div>
                  ${activeAdmin.age ? `<div class="tiny muted">${esc(activeAdmin.age)} yrs · ${esc(GENDER_OPTIONS.find((g) => g.id === draftGender)?.label || "")}</div>` : ""}
                </div>
              </div>

              <div class="avatar-picker-row">
                <label class="btn ghost-dark" style="cursor:pointer;margin:0;padding:8px 12px">
                  <input type="file" id="prof-avatar-file" accept="image/jpeg,image/png,image/webp" class="hidden" />
                  Upload image
                </label>
                <button type="button" class="btn ghost-dark" id="prof-avatar-reset">Use default</button>
              </div>
              <div class="preset-grid" id="prof-presets">
                ${AVATAR_PRESETS.map((p) => `<button type="button" class="preset-orb ${draftAvatar === p.id ? "active" : ""}" data-preset="${esc(p.id)}" title="${esc(p.label)}">${renderAvatarInner(activeAdmin.username, p.id, 34)}</button>`).join("")}
              </div>

              <div style="margin:10px 0">
                <label style="font-size:12px;font-weight:700">Date of Birth (Day · Month · Year)</label>
                <div class="dob-grid">
                  <select id="prof-dob-d"><option value="">Day</option>${dayOpts.map((d) => `<option value="${d}" ${curD === d ? "selected" : ""}>${Number(d)}</option>`).join("")}</select>
                  <select id="prof-dob-m"><option value="">Month</option>${MONTHS.map((m, idx) => { const mv = String(idx + 1).padStart(2, "0"); return `<option value="${mv}" ${curM === mv ? "selected" : ""}>${m}</option>`; }).join("")}</select>
                  <select id="prof-dob-y"><option value="">Year</option>${yearOpts.map((y) => `<option value="${y}" ${curY === y ? "selected" : ""}>${y}</option>`).join("")}</select>
                </div>
              </div>

              <div style="margin:10px 0 14px">
                <label style="font-size:12px;font-weight:700">Gender</label>
                <div class="gender-pills" id="prof-gender-pills">
                  ${GENDER_OPTIONS.map((g) => `<button type="button" class="chip-btn ${draftGender === g.id ? "active" : ""}" data-gender="${esc(g.id)}">${esc(g.label)}</button>`).join("")}
                </div>
              </div>

              <button type="button" class="btn dark-sm" id="prof-save-details">Save Profile Details</button>

              <div class="profile-row" style="margin-top:14px">
                <div>
                  <strong style="font-size:13.5px">Email verification</strong>
                  <div class="tiny muted">${activeAdmin.emailVerified ? "Verified via Brevo OTP" : "Verify your admin email with a 6-digit OTP"}</div>
                </div>
                ${activeAdmin.emailVerified ? '<span class="chip verified">✓ Verified</span>' : '<button class="btn dark-sm" id="prof-ver-email">Verify Email</button>'}
              </div>
              <div id="prof-otp-wrap" class="hidden" style="padding:10px 0">
                <form id="prof-otp-form" style="max-width:300px">
                  <label>Enter 6-digit OTP</label>
                  <input id="prof-otp-input" type="text" maxlength="6" required />
                  <button type="submit" class="btn dark-sm">Confirm OTP</button>
                </form>
              </div>

              <div class="profile-row">
                <div>
                  <strong style="font-size:13.5px">Change password</strong>
                  <div class="tiny muted">Update your admin login password anytime</div>
                </div>
                <button class="btn ghost-dark" id="prof-toggle-pw">Update</button>
              </div>
              <form id="prof-pw-form" class="hidden" style="padding:10px 0;max-width:360px">
                <label>New Strong Password</label>
                <input id="prof-pw-new" type="password" required placeholder="8+ chars, upper, lower, number, symbol" />
                <label>Confirm Password</label>
                <input id="prof-pw-cf" type="password" required />
                <button type="submit" class="btn dark-sm">Save New Password</button>
              </form>

              <div class="profile-row">
                <div>
                  <strong style="font-size:13.5px">Last sign-in</strong>
                  <div class="tiny muted">${esc(fmtDate(activeAdmin.lastLoginAt))}</div>
                </div>
                <span class="chip">${esc(String(lastOverview?.storage || $("storage-label").textContent).toUpperCase())}</span>
              </div>
            </div>

            <div class="stack-col">
              <div class="ice-card" style="margin-bottom:0">
                <h3 style="font-size:18px;margin-bottom:4px">Alerts, Security &amp; App Lock</h3>
                <div class="profile-row">
                  <div>
                    <strong style="font-size:13.5px">Admin Notifications</strong>
                    <div class="tiny muted">${activeAdmin.notificationsSilent ? "Muted on this account" : "Alerting on Guide applications, tickets, reports & replies"}</div>
                  </div>
                  <label class="profile-switch">
                    <input type="checkbox" id="prof-notif-toggle" ${!activeAdmin.notificationsSilent ? "checked" : ""} />
                    <span></span>
                  </label>
                </div>
                <div class="profile-row">
                  <div>
                    <strong style="font-size:13.5px">App Lock (4-digit PIN)</strong>
                    <div class="tiny muted">${curLockOn ? "Protects console on open & resume" : "Require passcode when opening Admin"}</div>
                  </div>
                  <label class="profile-switch">
                    <input type="checkbox" id="prof-lock-toggle" ${curLockOn ? "checked" : ""} />
                    <span></span>
                  </label>
                </div>
                <div class="profile-row">
                  <div>
                    <strong style="font-size:13.5px">Passcode</strong>
                    <div class="tiny muted">${localStorage.getItem(LOCK_HASH_KEY) ? "Change your 4-digit PIN" : "Not set yet"}</div>
                  </div>
                  <button class="btn ghost-dark" id="prof-set-pin">${localStorage.getItem(LOCK_HASH_KEY) ? "Change PIN" : "Set PIN"}</button>
                </div>
                <div class="profile-row">
                  <div>
                    <strong style="font-size:13.5px">Fingerprint unlock</strong>
                    <div class="tiny muted">${esc(bioHint)}</div>
                  </div>
                  <label class="profile-switch">
                    <input type="checkbox" id="prof-bio-toggle" ${bioAvailable && localStorage.getItem(LOCK_BIO_KEY) !== "0" ? "checked" : ""} ${!bioAvailable || !curLockOn ? "disabled" : ""} />
                    <span></span>
                  </label>
                </div>
                <div style="padding-top:10px">
                  <strong style="font-size:13px">Auto-lock timer</strong>
                  <div class="chip-row">
                    ${LOCK_TIMEOUTS.map((o) => `<button type="button" class="chip-btn ${curTimeout === o.ms ? "active" : ""}" data-lock-to="${o.ms}">${esc(o.label)}</button>`).join("")}
                  </div>
                </div>
                ${curLockOn ? '<div style="margin-top:14px"><button type="button" class="btn dark-sm" id="prof-lock-now">Lock Now</button></div>' : ""}
              </div>

              <div class="dark-contrast-card">
                <h3 style="font-size:18px;color:#f4f7fc">Moxie Admin v1.2.0</h3>
                <p class="tiny" style="color:rgba(220,227,239,0.72);margin:6px 0 14px">Deep steel-blue server console with encrypted session handling, Guide review chat, and audited actions.</p>
                <button type="button" class="btn glass-sm" id="prof-logout">Sign out</button>
              </div>
            </div>
          </div>`;

        const updateAvatarDraft = (next) => {
          draftAvatar = next;
          $("prof-avatar-preview").innerHTML = renderAvatarInner(activeAdmin.username, draftAvatar, 54);
          content.querySelectorAll("[data-preset]").forEach((b) =>
            b.classList.toggle("active", b.dataset.preset === draftAvatar),
          );
        };
        content.querySelectorAll("[data-preset]").forEach((btn) =>
          btn.addEventListener("click", () => updateAvatarDraft(btn.dataset.preset)),
        );
        $("prof-avatar-reset").addEventListener("click", () => updateAvatarDraft(null));
        $("prof-avatar-file").addEventListener("change", (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          openAvatarCropper(file, (dataUrl) => updateAvatarDraft(dataUrl));
          e.target.value = "";
        });
        content.querySelectorAll("[data-gender]").forEach((btn) =>
          btn.addEventListener("click", () => {
            draftGender = btn.dataset.gender;
            content.querySelectorAll("[data-gender]").forEach((b) =>
              b.classList.toggle("active", b.dataset.gender === draftGender),
            );
          }),
        );
        $("prof-save-details").addEventListener("click", async () => {
          const d = $("prof-dob-d").value;
          const m = $("prof-dob-m").value;
          const y = $("prof-dob-y").value;
          const dob = d && m && y ? `${y}-${m}-${d}` : "";
          try {
            const res = await api("/api/admin/me", {
              method: "PATCH",
              body: {
                dob,
                gender: draftGender,
                avatarUrl: draftAvatar ?? "",
              },
            });
            activeAdmin = res.admin;
            refreshHeaderAvatar(activeAdmin);
            toast("Admin profile updated!");
            await renderTab("profile");
          } catch (err) {
            toast(err.message, true);
          }
        });
        $("prof-notif-toggle").addEventListener("change", async (e) => {
          try {
            const res = await api("/api/admin/me", {
              method: "PATCH",
              body: { notificationsSilent: !e.target.checked },
            });
            activeAdmin = res.admin;
            toast(e.target.checked ? "Admin alerts active." : "Admin alerts muted.");
            void renderTab("profile");
          } catch (err) {
            toast(err.message, true);
          }
        });

        if ($("prof-ver-email")) {
          $("prof-ver-email").addEventListener("click", async () => {
            try {
              const res = await api("/api/admin/me/verify/send", { method: "POST", body: { channel: "email" } });
              $("prof-otp-wrap").classList.remove("hidden");
              toast(res.delivered ? "OTP sent to your email." : res.devCode ? `Dev OTP: ${res.devCode}` : "Email sender not configured.");
            } catch (err) { toast(err.message, true); }
          });
        }
        $("prof-otp-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          try {
            await api("/api/admin/me/verify/confirm", { method: "POST", body: { channel: "email", code: $("prof-otp-input").value.trim() } });
            toast("Email verified!");
            await renderTab("profile");
          } catch (err) { toast(err.message, true); }
        });
        $("prof-toggle-pw").addEventListener("click", () => $("prof-pw-form").classList.toggle("hidden"));
        $("prof-pw-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const np = $("prof-pw-new").value;
          if (np !== $("prof-pw-cf").value) return toast("Passwords do not match.", true);
          try {
            await api("/api/admin/change-password", { method: "POST", body: { newPassword: np } });
            toast("Password updated!");
            await renderTab("profile");
          } catch (err) { toast(err.message, true); }
        });
        $("prof-lock-toggle").addEventListener("change", (e) => {
          if (e.target.checked && !localStorage.getItem(LOCK_HASH_KEY)) {
            e.target.checked = false;
            openPinModal();
            return;
          }
          localStorage.setItem(LOCK_ENABLED_KEY, e.target.checked ? "1" : "0");
          toast(e.target.checked ? "Admin App Lock enabled." : "Admin App Lock disabled.");
          void renderTab("profile");
        });
        $("prof-set-pin").addEventListener("click", openPinModal);
        if ($("prof-bio-toggle")) {
          $("prof-bio-toggle").addEventListener("change", (e) => {
            localStorage.setItem(LOCK_BIO_KEY, e.target.checked ? "1" : "0");
          });
        }
        content.querySelectorAll("[data-lock-to]").forEach((btn) =>
          btn.addEventListener("click", () => {
            localStorage.setItem(LOCK_TIMEOUT_KEY, btn.dataset.lockTo);
            void renderTab("profile");
          }),
        );
        if ($("prof-lock-now")) $("prof-lock-now").addEventListener("click", showLockScreen);
        $("prof-logout").addEventListener("click", () => void doLogout());
      }
    } catch (err) {
      content.innerHTML = `<div class="banner err">${esc(err.message)}</div>`;
    }
  }

  async function renderUsersTable(query) {
    const content = $("content");
    const data = await api(`/api/admin/users?q=${encodeURIComponent(query)}`);
    content.innerHTML = `
      <div class="ice-card">
        <div class="row-between" style="margin-bottom:12px">
          <div class="search-bar" style="margin-bottom:0;flex:1">
            <input id="user-search" type="text" placeholder="Search name or email…" value="${esc(query)}" />
            <button id="user-search-btn" class="btn dark-sm">Search</button>
          </div>
          <button id="clear-all-users-btn" class="btn danger">Clear All Accounts</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>User</th><th>Email</th><th>Role / Guide</th><th>Profile</th><th>Actions</th></tr></thead>
            <tbody>
              ${data.users
                .map(
                  (u) => `<tr>
                <td><strong>${esc(u.name)}</strong><br><span class="tiny muted">${esc(u.id.slice(0, 8))}</span></td>
                <td class="tiny">
                  ${u.email ? `${esc(u.email)} ${u.emailVerified ? "✅" : ""}` : "—"}
                </td>
                <td><span class="chip">${esc(u.role)}</span>${u.verificationStatus !== "none" ? ` <span class="chip ${esc(u.verificationStatus)}">${esc(u.verificationStatus)}</span>` : ""}</td>
                <td class="tiny muted">${esc(u.dob || "—")}<br>${esc(u.gender || "—")}</td>
                <td class="btn-group">
                  <button class="btn ghost-dark" data-edit='${esc(JSON.stringify({ id: u.id, name: u.name, role: u.role, verificationStatus: u.verificationStatus, emailVerified: u.emailVerified }))}'>Edit</button>
                  <button class="btn danger" data-del="${esc(u.id)}" data-name="${esc(u.name)}">Delete</button>
                </td>
              </tr>`,
                )
                .join("") || `<tr><td colspan="5" class="muted">No users found.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>`;
    $("user-search-btn").addEventListener("click", () =>
      void renderUsersTable($("user-search").value.trim()),
    );
    $("clear-all-users-btn").addEventListener("click", () => {
      openHeavyConfirm({
        title: "Clear ALL User Accounts",
        warning: `Permanently delete ALL ${data.users.length} user account(s), along with their Circles, Rooms, connections, messages, notifications, and support tickets? Admin accounts are preserved.`,
        execute: async (creds) => {
          const res = await api("/api/admin/users/clear-all", {
            method: "POST",
            body: creds,
          });
          toast(`Cleared ${res.deleted} user account(s).`);
        },
      });
    });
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
      <div class="ice-card">
        <div class="row-between">
          <div class="btn-group">
            ${data.availableTables
              .map(
                (t) =>
                  `<button class="btn ${t === table ? "dark-sm" : "ghost-dark"}" data-db-table="${esc(t)}">${esc(t)}</button>`,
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

  function openPinModal() {
    $("pin-1").value = "";
    $("pin-2").value = "";
    $("pin-error").classList.add("hidden");
    $("pin-modal").classList.remove("hidden");
    $("pin-1").focus();
  }
  $("pin-cancel").addEventListener("click", () => $("pin-modal").classList.add("hidden"));
  $("pin-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const p1 = $("pin-1").value.replace(/\D/g, "");
    const p2 = $("pin-2").value.replace(/\D/g, "");
    if (p1.length !== 4) {
      $("pin-error").textContent = "Enter exactly 4 digits.";
      $("pin-error").classList.remove("hidden");
      return;
    }
    if (p1 !== p2) {
      $("pin-error").textContent = "Passcodes do not match.";
      $("pin-error").classList.remove("hidden");
      return;
    }
    localStorage.setItem(LOCK_HASH_KEY, await sha256Hex(p1));
    localStorage.setItem(LOCK_ENABLED_KEY, "1");
    $("pin-modal").classList.add("hidden");
    toast("Admin App Lock PIN saved.");
    if (currentTab === "profile") void renderTab("profile");
  });

  $("lock-pad").querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", () => {
      const k = btn.dataset.key;
      if (k === "bio") {
        if (lockBioEnabled()) {
          try { window.MoxieAdminNative.promptFingerprint(); } catch {}
        }
      } else if (k === "del") {
        lockPinDraft = lockPinDraft.slice(0, -1);
        updateLockDots(false);
      } else if (/^\d$/.test(k)) {
        pushLockDigit(k);
      }
    });
  });

  document.addEventListener("keydown", (e) => {
    if (!isAppLocked || e.metaKey || e.ctrlKey || e.altKey) return;
    if (/^\d$/.test(e.key)) {
      e.preventDefault();
      pushLockDigit(e.key);
    } else if (e.key === "Backspace" || e.key === "Delete") {
      e.preventDefault();
      lockPinDraft = lockPinDraft.slice(0, -1);
      updateLockDots(false);
    } else if (e.key === "Escape") {
      e.preventDefault();
      lockPinDraft = "";
      updateLockDots(false);
    } else if (e.key === "Enter" && lockPinDraft.length === 4) {
      e.preventDefault();
      void verifyLockPin(lockPinDraft);
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      hiddenAt = Date.now();
    } else if (hiddenAt !== null) {
      const away = Date.now() - hiddenAt;
      hiddenAt = null;
      const to = lockTimeoutMs();
      if (lockEnabled() && to > 0 && away >= to && !isAppLocked) {
        showLockScreen();
      }
    }
  });

  window.addEventListener("resize", () => {
    const act = document.querySelector(".pill-nav .nav-pill.active");
    if (act) moveNavSlider(act);
  });

  function drawCropCanvas() {
    const canvas = $("avatar-crop-canvas");
    if (!canvas || !cropState.img) return;
    const ctx = canvas.getContext("2d");
    const size = canvas.width;
    ctx.clearRect(0, 0, size, size);
    const img = cropState.img;
    const baseScale = Math.max(size / img.width, size / img.height);
    const s = baseScale * cropState.zoom;
    const dw = img.width * s;
    const dh = img.height * s;
    const maxOx = Math.max(0, (dw - size) / 2);
    const maxOy = Math.max(0, (dh - size) / 2);
    cropState.ox = Math.max(-maxOx, Math.min(maxOx, cropState.ox));
    cropState.oy = Math.max(-maxOy, Math.min(maxOy, cropState.oy));
    const dx = (size - dw) / 2 + cropState.ox;
    const dy = (size - dh) / 2 + cropState.oy;
    ctx.drawImage(img, dx, dy, dw, dh);
  }

  let onCropDone = null;
  function openAvatarCropper(file, cb) {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        cropState = { img, zoom: 1, ox: 0, oy: 0, dragging: false, lx: 0, ly: 0 };
        onCropDone = cb;
        $("avatar-crop-zoom").value = "1";
        $("avatar-crop-modal").classList.remove("hidden");
        drawCropCanvas();
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  const cropCanvas = $("avatar-crop-canvas");
  if (cropCanvas) {
    cropCanvas.addEventListener("pointerdown", (e) => {
      cropState.dragging = true;
      cropState.lx = e.clientX;
      cropState.ly = e.clientY;
      cropCanvas.setPointerCapture?.(e.pointerId);
    });
    cropCanvas.addEventListener("pointermove", (e) => {
      if (!cropState.dragging) return;
      cropState.ox += e.clientX - cropState.lx;
      cropState.oy += e.clientY - cropState.ly;
      cropState.lx = e.clientX;
      cropState.ly = e.clientY;
      drawCropCanvas();
    });
    cropCanvas.addEventListener("pointerup", () => { cropState.dragging = false; });
    cropCanvas.addEventListener("pointercancel", () => { cropState.dragging = false; });
  }
  $("avatar-crop-zoom").addEventListener("input", (e) => {
    cropState.zoom = Number(e.target.value) || 1;
    drawCropCanvas();
  });
  $("avatar-crop-cancel").addEventListener("click", () => $("avatar-crop-modal").classList.add("hidden"));
  $("avatar-crop-save").addEventListener("click", () => {
    const c = $("avatar-crop-canvas");
    const out = c.toDataURL("image/jpeg", 0.84);
    $("avatar-crop-modal").classList.add("hidden");
    onCropDone?.(out);
  });

  // Guide Direct Email Modal
  $("ge-cancel").addEventListener("click", () => $("guide-email-modal").classList.add("hidden"));
  $("guide-email-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const uid = $("ge-uid").value;
    $("ge-send").disabled = true;
    try {
      const res = await api(`/api/admin/guides/${uid}/email`, {
        method: "POST",
        body: { subject: $("ge-subject").value.trim(), body: $("ge-body").value.trim() },
      });
      $("guide-email-modal").classList.add("hidden");
      toast(res.delivered ? "Email sent and logged in Guide chat!" : "Logged in Guide chat & user Inbox (email sender not delivered).");
    } catch (err) {
      toast(err.message, true);
    } finally {
      $("ge-send").disabled = false;
    }
  });

  // Guide Verification Chat Modal (with attachments)
  async function loadGuideChat(uid) {
    const thread = $("gc-thread");
    try {
      const data = await api(`/api/admin/guides/${uid}/messages`);
      if (!data.messages.length) {
        thread.innerHTML = '<div class="tiny muted" style="text-align:center;margin:auto">No messages yet. Ask for clearer documents or send an update below.</div>';
        return;
      }
      thread.innerHTML = data.messages
        .map((m) => {
          const isImg = m.hasAttachment && String(m.attachmentMime || "").startsWith("image/");
          const attHtml = m.hasAttachment
            ? isImg
              ? `<img class="chat-att-img" data-att-url="/api/admin/guides/${esc(uid)}/messages/${esc(m.id)}/attachment" data-att-name="${esc(m.attachmentName || "image")}" alt="${esc(m.attachmentName || "Attachment")}" src="" />`
              : `<button type="button" class="chat-att-doc" data-dl-url="/api/admin/guides/${esc(uid)}/messages/${esc(m.id)}/attachment" data-dl-name="${esc(m.attachmentName || "file")}">📎 ${esc(m.attachmentName || "Document")}</button>`
            : "";
          return `<div class="chat-bubble ${m.senderRole === "admin" ? "admin" : "user"}">
            <div class="chat-meta">${esc(m.senderRole === "admin" ? `${m.senderName} (Admin)` : m.senderName)} · ${esc(fmtDate(m.created))}</div>
            ${m.body ? `<div>${esc(m.body).replace(/\n/g, "<br>")}</div>` : ""}
            ${attHtml}
          </div>`;
        })
        .join("");
      thread.scrollTop = thread.scrollHeight;
      thread.querySelectorAll("[data-att-url]").forEach(async (img) => {
        try {
          const r = await fetch(img.dataset.attUrl, { headers: { Authorization: `Bearer ${token}` } });
          if (!r.ok) return;
          const b = await r.blob();
          const u = URL.createObjectURL(b);
          img.src = u;
          img.addEventListener("click", () => window.open(u, "_blank"));
        } catch {}
      });
      thread.querySelectorAll("[data-dl-url]").forEach((btn) =>
        btn.addEventListener("click", async () => {
          try {
            const r = await fetch(btn.dataset.dlUrl, { headers: { Authorization: `Bearer ${token}` } });
            if (!r.ok) throw new Error("Could not load file.");
            const b = await r.blob();
            const u = URL.createObjectURL(b);
            const a = document.createElement("a");
            a.href = u;
            a.download = btn.dataset.dlName || "attachment";
            a.click();
          } catch (err) {
            toast(err.message, true);
          }
        }),
      );
    } catch (err) {
      thread.innerHTML = `<div class="banner err">${esc(err.message)}</div>`;
    }
  }

  async function openGuideChat(uid, name, email) {
    $("gc-uid").value = uid;
    $("gc-title").textContent = `Verification Chat — ${name}`;
    $("gc-sub").textContent = email ? `Applicant: ${email}` : "In-app verification thread";
    guideChatPendingAtt = null;
    $("gc-att-preview").classList.add("hidden");
    $("gc-input").value = "";
    $("guide-chat-modal").classList.remove("hidden");
    await loadGuideChat(uid);
    if (guideChatTimer) clearInterval(guideChatTimer);
    guideChatTimer = setInterval(() => {
      if (!$("guide-chat-modal").classList.contains("hidden")) void loadGuideChat(uid);
    }, 4000);
  }

  $("gc-close").addEventListener("click", () => {
    $("guide-chat-modal").classList.add("hidden");
    if (guideChatTimer) { clearInterval(guideChatTimer); guideChatTimer = null; }
  });
  $("gc-file").addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3_500_000) {
      toast("Attachment must be under 3.5 MB.", true);
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      guideChatPendingAtt = {
        name: file.name,
        mime: file.type || "application/octet-stream",
        dataUrl: String(reader.result),
      };
      $("gc-att-preview").innerHTML = `📎 ${esc(file.name)} <button type="button" id="gc-att-rm" style="border:0;background:transparent;font-weight:800;cursor:pointer">✕</button>`;
      $("gc-att-preview").classList.remove("hidden");
      $("gc-att-rm").addEventListener("click", () => {
        guideChatPendingAtt = null;
        $("gc-att-preview").classList.add("hidden");
      });
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  });
  $("guide-chat-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const uid = $("gc-uid").value;
    const msg = $("gc-input").value.trim();
    if (!msg && !guideChatPendingAtt) return;
    $("gc-send").disabled = true;
    try {
      await api(`/api/admin/guides/${uid}/messages`, {
        method: "POST",
        body: {
          body: msg,
          alsoEmail: $("gc-also-email").checked,
          ...(guideChatPendingAtt
            ? {
                attachmentName: guideChatPendingAtt.name,
                attachmentMime: guideChatPendingAtt.mime,
                attachmentData: guideChatPendingAtt.dataUrl,
              }
            : {}),
        },
      });
      $("gc-input").value = "";
      guideChatPendingAtt = null;
      $("gc-att-preview").classList.add("hidden");
      await loadGuideChat(uid);
      toast("Message sent to applicant!");
    } catch (err) {
      toast(err.message, true);
    } finally {
      $("gc-send").disabled = false;
    }
  });

  // Notifications Modal Buttons
  $("admin-notif-btn").addEventListener("click", () => void openNotifModal());
  $("notif-close").addEventListener("click", () => $("notif-modal").classList.add("hidden"));
  $("notif-read-all").addEventListener("click", async () => {
    await api("/api/admin/notifications/read", { method: "POST", body: { all: true } }).catch(() => {});
    void pollAdminNotifications();
    void openNotifModal();
  });
  $("notif-clear-all").addEventListener("click", async () => {
    await api("/api/admin/notifications", { method: "DELETE" }).catch(() => {});
    seenAdminNotifIds.clear();
    void pollAdminNotifications();
    void openNotifModal();
  });

  $("admin-avatar").addEventListener("click", () => void renderTab("profile"));

  document.querySelectorAll(".nav-pill").forEach((btn) => {
    btn.addEventListener("click", () => void renderTab(btn.dataset.tab));
  });
  $("refresh-btn").addEventListener("click", () => void renderTab(currentTab));
  $("export-csv-btn").addEventListener("click", exportSummaryCsv);
  $("quick-search-btn").addEventListener("click", () => {
    void renderTab("users").then(() => {
      const inp = $("user-search");
      if (inp) inp.focus();
    });
  });

  const doLogout = async () => {
    if (notifPollTimer) { clearInterval(notifPollTimer); notifPollTimer = null; }
    await api("/api/admin/logout", { method: "POST" }).catch(() => {});
    token = "";
    activeAdmin = null;
    sessionStorage.removeItem(STORE_KEY);
    showLogin();
  };
  $("setup-logout").addEventListener("click", () => void doLogout());
  $("cp-logout").addEventListener("click", () => void doLogout());

  $("change-pass-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const np = $("cp-new").value;
    const cf = $("cp-confirm").value;
    $("cp-error").classList.add("hidden");
    if (np !== cf) {
      $("cp-error").textContent = "Passwords do not match.";
      $("cp-error").classList.remove("hidden");
      return;
    }
    $("cp-btn").disabled = true;
    try {
      const res = await api("/api/admin/change-password", {
        method: "POST",
        body: { newPassword: np },
      });
      $("cp-new").value = "";
      $("cp-confirm").value = "";
      toast("Personal password saved!");
      showApp(res.admin);
    } catch (err) {
      $("cp-error").textContent = err.message;
      $("cp-error").classList.remove("hidden");
    } finally {
      $("cp-btn").disabled = false;
    }
  });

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
      else if (data.admin?.mustChangePassword) showChangePassword(data.admin);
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
          activeAdmin = me.admin;
          if (lockEnabled()) showLockScreen();
          else if (me.admin?.mustCreateAdmin) showSetup();
          else if (me.admin?.mustChangePassword) showChangePassword(me.admin);
          else showApp(me.admin);
        } catch {
          token = "";
          sessionStorage.removeItem(STORE_KEY);
          showLogin();
        }
      } else {
        if (lockEnabled()) showLockScreen();
        else showLogin();
      }
    })
    .catch(() => showLogin());
})();
