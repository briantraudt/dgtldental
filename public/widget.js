(function () {
  "use strict";

  var script = document.currentScript;
  if (!script) return;
  var clinicId = script.getAttribute("data-clinic-id");
  if (!clinicId) return;
  var origin = new URL(script.src, window.location.href).origin;
  var sessionKey = "dgtl-session-" + clinicId;
  var sessionId = sessionStorage.getItem(sessionKey);
  if (!sessionId) {
    sessionId = Math.random().toString(36).slice(2) + Date.now().toString(36);
    sessionStorage.setItem(sessionKey, sessionId);
  }

  var colors = {
    navy: "#243056",
    ink: "#1c2438",
    muted: "#5c6578",
    line: "#e6e8ee",
    bg: "#ffffff",
    soft: "#f4f6fb",
  };

  var root = document.createElement("div");
  root.id = "dgtl-widget";
  root.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483647;font-family:Georgia,'Iowan Old Style',serif;";
  document.body.appendChild(root);

  var button = document.createElement("button");
  button.type = "button";
  button.setAttribute("aria-label", "Chat with the office");
  button.textContent = "Chat";
  button.style.cssText = "background:" + colors.navy + ";color:white;border:0;border-radius:999px;padding:12px 18px;font:600 15px/1 system-ui,sans-serif;box-shadow:0 8px 24px rgba(36,48,86,.25);cursor:pointer;";
  root.appendChild(button);

  var panel = document.createElement("section");
  panel.hidden = true;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Office chat");
  panel.style.cssText = "position:absolute;right:0;bottom:58px;width:min(360px,calc(100vw - 32px));height:520px;background:white;border:1px solid " + colors.line + ";border-radius:16px;box-shadow:0 16px 50px rgba(20,28,50,.2);flex-direction:column;overflow:hidden;display:none;";
  root.appendChild(panel);

  var header = document.createElement("div");
  header.style.cssText = "background:" + colors.navy + ";color:white;padding:14px 14px 12px;";
  header.innerHTML = '<div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><strong class="dgtl-name" style="font-family:system-ui,sans-serif;font-size:15px">Office chat</strong><button type="button" aria-label="Close chat" style="background:transparent;color:white;border:0;font-size:20px;cursor:pointer;line-height:1">×</button></div><p style="margin:8px 0 0;font:12px/1.4 system-ui,sans-serif;opacity:.9">Not dental advice. Call us about your health, and please don\'t share health details here. In an emergency, call 911.</p>';
  panel.appendChild(header);

  var log = document.createElement("div");
  log.style.cssText = "flex:1;overflow:auto;padding:12px;background:" + colors.soft + ";display:flex;flex-direction:column;gap:8px;";
  panel.appendChild(log);

  var form = document.createElement("form");
  form.style.cssText = "display:flex;gap:8px;padding:10px;border-top:1px solid " + colors.line + ";background:white;";
  form.innerHTML = '<input aria-label="Message" maxlength="500" placeholder="Hours, insurance, directions…" style="flex:1;border:1px solid ' + colors.line + ';border-radius:10px;padding:10px;font:14px/1.3 system-ui,sans-serif" /><button type="submit" style="background:' + colors.navy + ';color:white;border:0;border-radius:10px;padding:0 12px;font:600 14px system-ui,sans-serif;cursor:pointer">Send</button>';
  panel.appendChild(form);

  var hint = document.createElement("p");
  hint.textContent = "Please don't share symptoms or health details.";
  hint.style.cssText = "margin:0;padding:0 12px 10px;font:11px/1.3 system-ui,sans-serif;color:" + colors.muted + ";background:white;";
  panel.appendChild(hint);

  var officePhone = "";

  function addBubble(text, mine) {
    var bubble = document.createElement("div");
    bubble.textContent = text;
    bubble.style.cssText = "max-width:88%;padding:10px 12px;border-radius:12px;font:14px/1.45 system-ui,sans-serif;white-space:pre-wrap;" + (mine
      ? "margin-left:auto;background:" + colors.navy + ";color:white;"
      : "background:white;color:" + colors.ink + ";border:1px solid " + colors.line + ";");
    log.appendChild(bubble);
    log.scrollTop = log.scrollHeight;
  }

  function leadForm() {
    if (log.querySelector("[data-lead]")) return;
    var box = document.createElement("form");
    box.setAttribute("data-lead", "1");
    box.style.cssText = "background:white;border:1px solid " + colors.line + ";border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:8px;";
    box.innerHTML = '<p style="margin:0;font:13px/1.4 system-ui,sans-serif;color:' + colors.ink + '">Leave your name and a phone or email. The office will call you. Don\'t include symptoms.</p>'
      + '<input name="name" required maxlength="80" placeholder="Your name" aria-label="Your name" style="border:1px solid ' + colors.line + ';border-radius:8px;padding:8px;font:14px system-ui,sans-serif" />'
      + '<input name="contact" required maxlength="160" placeholder="Phone or email" aria-label="Phone or email" style="border:1px solid ' + colors.line + ';border-radius:8px;padding:8px;font:14px system-ui,sans-serif" />'
      + '<input name="reason" required maxlength="200" placeholder="New patient, insurance, appointment" aria-label="Reason for calling" style="border:1px solid ' + colors.line + ';border-radius:8px;padding:8px;font:14px system-ui,sans-serif" />'
      + '<button type="submit" style="background:' + colors.navy + ';color:white;border:0;border-radius:8px;padding:8px;font:600 14px system-ui,sans-serif;cursor:pointer">Ask the office to call</button>';
    box.addEventListener("submit", function (event) {
      event.preventDefault();
      var data = new FormData(box);
      post("/api/widget/lead", {
        clinicId: clinicId,
        sessionId: sessionId,
        name: data.get("name"),
        contact: data.get("contact"),
        reason: data.get("reason"),
      }).then(function (result) {
        box.remove();
        addBubble(result.ok ? "Thanks. The office has your note" + (officePhone ? " and you can also call " + officePhone : "") + "." : (result.error || "Could not save that. Please call the office."), false);
      });
    });
    log.appendChild(box);
    log.scrollTop = log.scrollHeight;
  }

  function post(path, payload) {
    return fetch(origin + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).then(function (response) {
      return response.json().then(function (json) {
        if (!response.ok) throw new Error(json.error || "Something went wrong.");
        return json;
      });
    }).catch(function (error) {
      return { error: error.message || "The chat is unavailable right now. Please call the office." };
    });
  }

  function setOpen(open) {
    panel.hidden = !open;
    panel.style.display = open ? "flex" : "none";
    button.hidden = open;
    button.style.display = open ? "none" : "";
  }

  button.addEventListener("click", function () {
    setOpen(true);
    if (!log.childElementCount) {
      post("/api/widget/header", { clinicId: clinicId }).then(function (result) {
        var name = result.header && result.header.name ? result.header.name : "this office";
        officePhone = result.header && result.header.phone ? result.header.phone : "";
        header.querySelector(".dgtl-name").textContent = name;
        addBubble("Hi, I can help with hours, services, insurance, directions, and how to reach " + name + ".", false);
        if (result.error) addBubble(result.error, false);
      });
    }
  });

  header.querySelector("button").addEventListener("click", function () {
    setOpen(false);
  });

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var input = form.querySelector("input");
    var message = input.value.trim();
    if (!message) return;
    input.value = "";
    addBubble(message, true);
    post("/api/widget/chat", { clinicId: clinicId, sessionId: sessionId, message: message }).then(function (result) {
      addBubble(result.reply || result.error || "Please call the office.", false);
      if (result.showLead) leadForm();
    });
  });

  var call = document.createElement("button");
  call.type = "button";
  call.textContent = "Ask us to call you";
  call.style.cssText = "margin:0 10px 10px;background:white;color:" + colors.navy + ";border:1px solid " + colors.line + ";border-radius:8px;padding:8px;font:600 13px system-ui,sans-serif;cursor:pointer;";
  call.addEventListener("click", leadForm);
  panel.insertBefore(call, hint);
})();
