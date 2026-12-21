/**
 * Don Bosco Battambang — GitHub Pages <-> Google Apps Script RPC Bridge (v3)
 * • Polyfills google.script.run & google.script.history for standalone GitHub Pages hosting.
 * • Automatic Login-style Loading Spinner & Disabled Guard for EVERY button calling GAS RPC
 *   (covers all 4 Staff Modules: Portal & Docs, Profile, Attendance, Scores — including confirm() actions,
 *    handlers that set btn.disabled=true without loading text, and cross-module navigation links).
 * • Global z-index layering fix so modals & toasts always appear cleanly above the sticky .sso-nav bar.
 */
(function () {
  "use strict";
  var LOCAL_MOD_MAP = {
    portal:  "./index.html",
    profile: "./profile.html",
    attend:  "./attend.html",
    scores:  "./scores.html"
  };

  var SILENT_RPCS = {
    apiSsoLogout: true,
    apiArchiveDocumentToDrive: true,
    __ping: true
  };

  // Inject smooth spinner CSS + global modal/toast z-index layering above sticky .sso-nav (z-index:65)
  function ensureSpinnerCss() {
    if (typeof document === "undefined" || document.getElementById("gbSpinStyle")) return;
    var st = document.createElement("style");
    st.id = "gbSpinStyle";
    st.textContent =
      "@keyframes gbSpin{to{transform:rotate(360deg)}}" +
      ".gb-spin{display:inline-block;width:13px;height:13px;border:2px solid currentColor;border-top-color:transparent;border-radius:50%;vertical-align:-2px;margin-right:5px;animation:gbSpin .7s linear infinite}" +
      ".gb-spin-only{margin-right:0}" +
      "button[data-gb-loading='1'],a[data-gb-loading='1']{opacity:.78 !important;cursor:wait !important;pointer-events:none !important}" +
      ".modal-bg,.modal{z-index:200 !important}" +
      ".doc-prev-bg{z-index:250 !important}" +
      ".toast,#toast{z-index:300 !important}";
    (document.head || document.documentElement).appendChild(st);
  }

  // Track the most recently clicked button (survives synchronous window.confirm dialogs!)
  var lastBtn = null;
  var lastBtnTs = 0;

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", ensureSpinnerCss);
    } else {
      ensureSpinnerCss();
    }

    document.addEventListener("click", function (ev) {
      if (!ev || !ev.target || !ev.target.closest) return;
      var btn = ev.target.closest("button");
      if (btn) {
        lastBtn = btn;
        lastBtnTs = Date.now();
        return;
      }
      // Also show instant loading feedback on same-tab Module navigation links (<a class="sso-link"> / <a class="btn">)
      var a = ev.target.closest("a.sso-link, a.btn, a.portal-back-link, a.btn-reload");
      if (a && !ev.ctrlKey && !ev.metaKey && !ev.shiftKey && ev.button === 0) {
        var href = String(a.getAttribute("href") || "").trim();
        var tgt = String(a.getAttribute("target") || "").toLowerCase();
        if (href && href.indexOf("#") !== 0 && href.indexOf("javascript:") !== 0 && tgt !== "_blank" && !a.hasAttribute("download")) {
          ensureSpinnerCss();
          if (a.getAttribute("data-gb-loading") !== "1") {
            a.setAttribute("data-gb-loading", "1");
            a.innerHTML = '<span class="gb-spin"></span>' + a.innerHTML;
          }
        }
      }
    }, true);
  }

  // Wrap window.confirm so Delete/Revoke/Reset buttons keep loading attribution after user clicks OK
  if (typeof window !== "undefined" && typeof window.confirm === "function") {
    var origConfirm = window.confirm;
    window.confirm = function (msg) {
      var ok = origConfirm.call(window, msg);
      if (ok && lastBtn) lastBtnTs = Date.now();
      return ok;
    };
  }

  function isExcludedButton(btn) {
    if (!btn) return true;
    var cls = " " + String(btn.className || "") + " ";
    var id = String(btn.id || "");
    if (id === "btnLogout") return true;
    if (/ (tab|lm-btn|btn-x|btn-close|sso-out-mini|btn-out|cln-combo-ico) /.test(cls)) return true;
    return false;
  }

  function pickLoadingLabel(rawText) {
    var txt = String(rawText || "").replace(/\s+/g, " ").trim();
    // Strip leading/trailing emojis/symbols to check if it's an icon-only button (e.g. "🗑️", "✏️", "✕")
    var letters = txt.replace(/[\u{1F000}-\u{1FAFF}\u2600-\u27BF\uFE0F\u200D✕✖✓✔➕➖🔄⏳⚡⛔🚪👁️📝💾📥📤📨🗑️⚙️🎨👥📅🔑📲🏫👤📊🏆🏅🖨️📑]/gu, "").trim();
    if (!letters || letters.length <= 2) return ""; // Spinner only so tiny icon buttons keep exact width!
    if (/រក្សាទុក|save/i.test(txt)) return "កំពុងរក្សាទុក...";
    if (/ផ្ញើ|send|telegram/i.test(txt)) return "កំពុងផ្ញើ...";
    if (/លុប|delete|revoke|ផ្ដាច់|បង្ខំចាកចេញ|ដក/i.test(txt)) return "កំពុងដំណើរការ...";
    if (/excel|pdf|word|បោះពុម្ព|export|preview|បង្កើត|backup/i.test(txt)) return "កំពុងបង្កើត...";
    if (/upload|ផ្ទុកឡើង|import/i.test(txt)) return "កំពុងផ្ទុកឡើង...";
    if (/បន្ថែម|add/i.test(txt)) return "កំពុងបន្ថែម...";
    if (/ទាញ|sync|គណនា|refresh|សាកម្ដងទៀត|មើល|ជ្រើស/i.test(txt)) return "កំពុងទាញទិន្នន័យ...";
    if (/អនុម័ត|approve/i.test(txt)) return "កំពុងអនុម័ត...";
    if (/បដិសេធ|reject/i.test(txt)) return "កំពុងបដិសេធ...";
    if (/បញ្ជាក់|reset|តេស្ត|test/i.test(txt)) return "កំពុងដំណើរការ...";
    return "កំពុងដំណើរការ...";
  }

  function hasCustomLoadingText(btn) {
    if (!btn) return false;
    if (btn.querySelector && btn.querySelector(".gb-spin")) return true;
    var txt = String(btn.textContent || "").trim();
    return /⏳|កំពុង|loading|\.\.\.|…/i.test(txt);
  }

  function acquireAutoBtnLoading(fnName) {
    if (SILENT_RPCS[fnName] || typeof document === "undefined") return function () {};
    var btn = lastBtn;
    if (!btn || (Date.now() - lastBtnTs) > 650) return function () {};
    if (isExcludedButton(btn)) return function () {};
    if (document.body && !document.body.contains(btn)) return function () {};

    // Already managed by our auto-loader (e.g. 1 click fired 2 parallel RPCs) -> ref-count!
    if (btn.getAttribute("data-gb-loading") === "1") {
      btn._gbCount = (btn._gbCount || 1) + 1;
      return makeRelease(btn);
    }

    // If the button ALREADY shows its own custom loading text (e.g. #btnLogin "⏳ កំពុងចូលប្រព័ន្ធ..."), leave it untouched!
    // If it was ONLY disabled without loading text (e.g. Leave Approve/Reject buttons), STILL show the spinner!
    if (btn.disabled && hasCustomLoadingText(btn)) return function () {};

    ensureSpinnerCss();
    btn._gbWasDisabled = !!btn.disabled;
    btn._gbOrigHtml = btn.innerHTML;
    btn._gbCount = 1;
    btn.setAttribute("data-gb-loading", "1");
    btn.disabled = true;

    var lbl = pickLoadingLabel(btn.textContent || "");
    btn.innerHTML = lbl
      ? ('<span class="gb-spin"></span>' + lbl)
      : '<span class="gb-spin gb-spin-only"></span>';

    // Safety failsafe: never allow a button to stay stuck > 35s
    btn._gbTimer = setTimeout(function () { forceRelease(btn, true); }, 35000);
    return makeRelease(btn);
  }

  function forceRelease(btn, fromTimeout) {
    if (!btn || btn.getAttribute("data-gb-loading") !== "1") return;
    if (btn._gbTimer) { clearTimeout(btn._gbTimer); btn._gbTimer = null; }
    btn._gbCount = 0;
    btn.removeAttribute("data-gb-loading");
    if (!btn._gbWasDisabled || fromTimeout) btn.disabled = false;
    btn._gbWasDisabled = false;
    if (btn._gbOrigHtml !== undefined) {
      btn.innerHTML = btn._gbOrigHtml;
      btn._gbOrigHtml = undefined;
    }
  }

  function makeRelease(btn) {
    var released = false;
    return function release() {
      if (released) return;
      released = true;
      if (!btn || btn.getAttribute("data-gb-loading") !== "1") return;
      btn._gbCount = Math.max(0, (btn._gbCount || 1) - 1);
      if (btn._gbCount === 0) forceRelease(btn);
    };
  }

  function rewriteNavUrls(data) {
    if (data && typeof data === "object" && Array.isArray(data.nav)) {
      data.nav = data.nav.map(function (item) {
        if (item && item.id && LOCAL_MOD_MAP[item.id]) {
          return Object.assign({}, item, { url: LOCAL_MOD_MAP[item.id] });
        }
        return item;
      });
    }
    return data;
  }

  function invokeRpc(fnName, args, onOk, onFail, userObj) {
    var apiUrl = String(window.GAS_API_URL || "").trim();
    if (!apiUrl) {
      if (typeof onFail === "function") onFail(new Error("Missing GAS_API_URL"), userObj);
      return;
    }
    var releaseBtn = acquireAutoBtnLoading(fnName);

    fetch(apiUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ __rpc: fnName, args: args }),
      redirect: "follow"
    })
      .then(function (res) {
        if (!res.ok) throw new Error("NetworkError: HTTP " + res.status);
        return res.text();
      })
      .then(function (txt) {
        var parsed;
        try {
          parsed = JSON.parse(txt);
        } catch (e) {
          throw new Error("NetworkError: Invalid server response");
        }
        releaseBtn();
        if (parsed && parsed.ok === true) {
          var data = rewriteNavUrls(parsed.data);
          if (typeof onOk === "function") onOk(data, userObj);
        } else {
          var msg = (parsed && parsed.error) ? String(parsed.error) : "Server error";
          if (typeof onFail === "function") onFail(new Error(msg), userObj);
        }
      })
      .catch(function (err) {
        releaseBtn();
        if (typeof onFail === "function") {
          var e = err instanceof Error ? err : new Error(String(err || "NetworkError"));
          if (!/NetworkError|HTTP|TIMEOUT/i.test(e.message) && /Failed to fetch|Load failed|Network/i.test(e.message)) {
            e = new Error("NetworkError: " + e.message);
          }
          onFail(e, userObj);
        }
      });
  }

  function createRunner(state) {
    var st = state || { ok: null, fail: null, userObj: undefined };
    return new Proxy({}, {
      get: function (_target, prop) {
        if (typeof prop === "symbol" || prop === "then" || prop === "toJSON") return undefined;
        if (prop === "withSuccessHandler") {
          return function (fn) { return createRunner({ ok: fn, fail: st.fail, userObj: st.userObj }); };
        }
        if (prop === "withFailureHandler") {
          return function (fn) { return createRunner({ ok: st.ok, fail: fn, userObj: st.userObj }); };
        }
        if (prop === "withUserObject") {
          return function (obj) { return createRunner({ ok: st.ok, fail: st.fail, userObj: obj }); };
        }
        return function () {
          var args = Array.prototype.slice.call(arguments);
          invokeRpc(String(prop), args, st.ok, st.fail, st.userObj);
        };
      }
    });
  }

  window.google = window.google || {};
  window.google.script = window.google.script || {};
  window.google.script.run = createRunner();
  window.google.script.history = {
    replace: function () {
      try {
        if (window.history && window.history.replaceState && window.location.search) {
          window.history.replaceState(null, "", window.location.pathname + (window.location.hash || ""));
        }
      } catch (e) {}
    },
    push: function () {}
  };
})();
