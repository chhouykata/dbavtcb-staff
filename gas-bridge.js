/**
 * Don Bosco Battambang — GitHub Pages <-> Google Apps Script RPC Bridge
 * Polyfills google.script.run & google.script.history for standalone GitHub Pages hosting.
 */
(function () {
  "use strict";
  var LOCAL_MOD_MAP = {
    portal:  "./index.html",
    profile: "./profile.html",
    attend:  "./attend.html",
    scores:  "./scores.html"
  };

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
        if (parsed && parsed.ok === true) {
          var data = rewriteNavUrls(parsed.data);
          if (typeof onOk === "function") onOk(data, userObj);
        } else {
          var msg = (parsed && parsed.error) ? String(parsed.error) : "Server error";
          if (typeof onFail === "function") onFail(new Error(msg), userObj);
        }
      })
      .catch(function (err) {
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
