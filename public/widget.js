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
    navy: "#20374f",
    ink: "#1b3043",
    muted: "#546574",
    line: "#cdd5d8",
    bg: "#ffffff",
    soft: "#f4f4ef",
  };

  var root = document.createElement("div");
  root.id = "dgtl-widget";
  root.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483647;font-family:Arial,Helvetica,sans-serif;";
  document.body.appendChild(root);

  var button = document.createElement("button");
  button.type = "button";
  button.setAttribute("aria-label", "Chat with the office");
  button.textContent = "Chat";
  button.style.cssText = "background:" + colors.navy + ";color:white;border:0;border-radius:0;min-height:46px;padding:12px 18px;font:700 15px/1 Arial,Helvetica,sans-serif;cursor:pointer;";
  root.appendChild(button);

  var panel = document.createElement("section");
  panel.hidden = true;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Office chat");
  panel.style.cssText = "position:absolute;right:0;bottom:0;width:min(380px,calc(100vw - 32px));height:520px;max-height:calc(100vh - 32px);max-height:calc(100dvh - 32px);background:white;box-sizing:border-box;border:1px solid " + colors.line + ";border-radius:0;border-top:4px solid #8fb7a8;flex-direction:column;overflow:hidden;display:none;";
  root.appendChild(panel);

  var header = document.createElement("div");
  header.style.cssText = "background:" + colors.navy + ";color:white;padding:14px 14px 12px;";
  header.innerHTML = '<div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><strong class="dgtl-name" style="font-family:Arial,Helvetica,sans-serif;font-size:16px">Office chat</strong><button type="button" aria-label="Close chat" style="background:transparent;color:white;border:0;font-size:22px;min-width:44px;min-height:44px;cursor:pointer;line-height:1">×</button></div><p style="margin:8px 0 0;font:12px/1.4 system-ui,sans-serif;opacity:.9">Not dental advice. Call us about your health, and please don\'t share health details here. In an emergency, call 911.</p>';
  panel.appendChild(header);

  var log = document.createElement("div");
  log.style.cssText = "flex:1;min-height:0;overflow:auto;padding:0 14px;background:white;display:flex;flex-direction:column;gap:0;";
  log.setAttribute("role", "log");
  log.setAttribute("aria-live", "polite");
  panel.appendChild(log);

  var form = document.createElement("form");
  form.style.cssText = "display:flex;gap:8px;padding:10px;border-top:1px solid " + colors.line + ";background:white;";
  form.innerHTML = '<input aria-label="Message" maxlength="500" placeholder="Hours, insurance, directions…" style="flex:1;min-width:0;min-height:44px;box-sizing:border-box;border:1px solid ' + colors.line + ';border-radius:0;padding:10px;font:16px/1.3 Arial,Helvetica,sans-serif" /><button type="submit" style="background:' + colors.navy + ';color:white;border:0;border-radius:0;min-height:44px;padding:0 12px;font:700 14px Arial,Helvetica,sans-serif;cursor:pointer">Send</button>';
  panel.appendChild(form);

  var hint = document.createElement("p");
  hint.textContent = "Please don't share symptoms or health details.";
  hint.style.cssText = "margin:0;padding:0 12px 10px;font:11px/1.3 system-ui,sans-serif;color:" + colors.muted + ";background:white;";
  panel.appendChild(hint);

  var officePhone = "";

  function addBubble(text, mine) {
    var bubble = document.createElement("div");
    var speaker = document.createElement("div");
    speaker.textContent = mine ? "You" : "DGTL";
    speaker.style.cssText = "font:700 11px/1.4 Arial,Helvetica,sans-serif;color:" + (mine ? colors.muted : "#316951") + ";margin-bottom:7px;";
    var message = document.createElement("div");
    message.textContent = text;
    message.style.cssText = "font:14px/1.5 Arial,Helvetica,sans-serif;white-space:pre-wrap;overflow-wrap:anywhere;" + (mine
      ? "font-weight:700;color:" + colors.ink + ";"
      : "color:" + colors.ink + ";border-left:2px solid #6d9686;padding-left:10px;");
    bubble.style.cssText = "padding:14px 0;border-bottom:1px solid " + colors.line + ";min-width:0;";
    bubble.appendChild(speaker);
    bubble.appendChild(message);
    log.appendChild(bubble);
    log.scrollTop = log.scrollHeight;
  }

  function leadForm() {
    if (log.querySelector("[data-lead]")) return;
    var box = document.createElement("form");
    box.setAttribute("data-lead", "1");
    box.style.cssText = "background:white;border:1px solid " + colors.line + ";border-radius:0;padding:12px;display:flex;flex-direction:column;gap:8px;";
    box.innerHTML = '<p style="margin:0;font:13px/1.4 system-ui,sans-serif;color:' + colors.ink + '">Request a callback using your name and a phone or email. Do not include symptoms or health details.</p>'
      + '<input name="name" required maxlength="80" placeholder="Your name" aria-label="Your name" style="border:1px solid ' + colors.line + ';border-radius:0;min-height:44px;min-width:0;box-sizing:border-box;padding:8px;font:16px Arial,Helvetica,sans-serif" />'
      + '<input name="contact" required maxlength="160" placeholder="Phone or email" aria-label="Phone or email" style="border:1px solid ' + colors.line + ';border-radius:0;min-height:44px;min-width:0;box-sizing:border-box;padding:8px;font:16px Arial,Helvetica,sans-serif" />'
      + '<select name="reason" required aria-label="Callback purpose" style="border:1px solid ' + colors.line + ';border-radius:0;min-height:44px;min-width:0;box-sizing:border-box;padding:8px;font:16px Arial,Helvetica,sans-serif"><option value="" disabled selected>Choose a callback purpose</option><option>New patient inquiry</option><option>Insurance question</option><option>Office information</option><option>General callback request</option></select>'
      + '<button type="submit" style="background:' + colors.navy + ';color:white;border:0;border-radius:0;min-height:44px;padding:8px;font:700 14px Arial,Helvetica,sans-serif;cursor:pointer">Ask the office to call</button>';
    var submitting = false;
    box.addEventListener("submit", function (event) {
      event.preventDefault();
      if (submitting) return;
      submitting = true;
      var data = new FormData(box);
      box.querySelector("button[type=submit]").disabled = true;
      post("/api/widget/lead", {
        clinicId: clinicId,
        sessionId: sessionId,
        name: data.get("name"),
        contact: data.get("contact"),
        reason: data.get("reason"),
      }).then(function (result) {
        box.remove();
        var callOffice = officePhone ? " Please call the office at " + officePhone + "." : " Please call the office.";
        if (result.ok === true) {
          if (result.email === "sent") {
            addBubble("Your callback request was saved and an email notification was submitted." + callOffice, false);
          } else {
            addBubble("Your callback request was saved, but the office email notification could not be confirmed." + callOffice, false);
          }
        } else {
          addBubble("We could not confirm that your callback request was saved." + callOffice, false);
        }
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
  call.style.cssText = "margin:0 10px 10px;background:white;color:" + colors.navy + ";border:1px solid " + colors.line + ";border-radius:0;min-height:44px;padding:8px;font:700 13px Arial,Helvetica,sans-serif;cursor:pointer;";
  call.addEventListener("click", leadForm);
  panel.insertBefore(call, hint);
})();

