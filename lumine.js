/* Lumine AI chat. Talks only to /api/lumine on this site. */
(function () {
  "use strict";
  if (window.__lumine) return;
  window.__lumine = true;

var WELCOME = "Hello. What would you like to explore?";
  var STORE = "lumine-chat-v1";

  function loadHistory() {
    try {
      var saved = JSON.parse(sessionStorage.getItem(STORE) || "[]");
      if (!Array.isArray(saved)) return [];
      return saved.filter(function (row) {
        return row && (row.role === "user" || row.role === "assistant") && typeof row.content === "string";
      }).slice(-8);
    } catch (e) {
      return [];
    }
  }

  function saveHistory(items) {
    try { sessionStorage.setItem(STORE, JSON.stringify(items.slice(-8))); } catch (e) {}
  }

  var history = loadHistory();
  var busy = false;

  var style = document.createElement("style");
  style.textContent = ""
    + "#lumine-launch{position:fixed;right:18px;bottom:18px;z-index:80;display:flex;align-items:center;gap:9px;height:58px;padding:7px 18px 7px 8px;border:1px solid #c2a366;border-radius:999px;background:#3a332c;color:#f6f1e6;font:800 15px Inter,Arial,sans-serif;letter-spacing:.04em;cursor:pointer;box-shadow:0 10px 28px rgba(43,38,34,.28);transition:transform .18s ease,box-shadow .18s ease}"
    + "#lumine-launch:hover{transform:translateY(-2px);box-shadow:0 14px 32px rgba(43,38,34,.34)}"
    + "#lumine-launch img{width:42px;height:42px;border-radius:50%;object-fit:cover;background:#efe8da}"
    + "#lumine-launch:focus-visible{outline:3px solid #c2a366;outline-offset:3px}"
    + "#lumine-panel{position:fixed;right:18px;bottom:86px;z-index:80;width:min(380px,calc(100vw - 24px));height:min(560px,calc(100vh - 110px));display:none;flex-direction:column;background:#f6f1e6;color:#2b2622;border:1px solid #d9ccb4;border-radius:18px;overflow:hidden;box-shadow:0 18px 50px rgba(43,38,34,.28)}"
    + "#lumine-panel.is-open{display:flex}"
    + "#lumine-head{display:flex;align-items:center;gap:10px;padding:12px 14px;background:#3a332c;color:#f6f1e6}"
    + "#lumine-head img{width:36px;height:36px;border-radius:50%;object-fit:cover;background:#efe8da}"
    + "#lumine-head strong{display:block;font:800 15px Inter,Arial,sans-serif}"
    + "#lumine-head span{display:block;font:500 12px Inter,Arial,sans-serif;color:#e7d7bc}"
    + "#lumine-close{margin-left:auto;background:transparent;border:0;color:#f6f1e6;font-size:22px;line-height:1;cursor:pointer}"
    + "#lumine-log{flex:1;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:10px}"
    + ".lumine-msg{max-width:92%;padding:10px 12px;border-radius:14px;font:16px/1.45 Georgia,serif;white-space:pre-wrap;overflow-wrap:anywhere}"
    + ".lumine-msg.assistant{align-self:flex-start;background:#fff;border:1px solid #e4d8c4}"
    + ".lumine-msg a{color:#8a5a2b;font-weight:700;text-decoration:underline}"
    + ".lumine-copy{align-self:flex-start;margin:-2px 0 4px 2px;padding:0;border:0;background:transparent;color:#8a5a2b;font:700 12px Inter,Arial,sans-serif;cursor:pointer}"
    + "#lumine-status{min-height:18px;padding:0 14px 6px;font:600 12px Inter,Arial,sans-serif;color:#8a5a2b}"
    + "#lumine-form{display:flex;gap:8px;padding:12px;border-top:1px solid #d9ccb4;background:#ede4d1}"
    + "#lumine-input{flex:1;border:1px solid #d9ccb4;border-radius:999px;padding:11px 14px;font:16px Inter,Arial,sans-serif;background:#fff;color:#2b2622}"
    + "#lumine-send{border:0;border-radius:999px;padding:0 16px;background:#8a5a2b;color:#f6f1e6;font:800 14px Inter,Arial,sans-serif;cursor:pointer}"
    + "#lumine-send:disabled{opacity:.55;cursor:default}"
    + "@media (max-width:600px){#lumine-panel{right:8px;left:8px;bottom:78px;width:auto;height:min(70vh,560px)}#lumine-launch{right:12px;bottom:12px}}"
    + "@media (prefers-color-scheme:dark){#lumine-panel{background:#241f1b;color:#f6f1e6;border-color:#4a4036}#lumine-form{background:#2c261f;border-color:#4a4036}#lumine-input{background:#1b1714;color:#f6f1e6;border-color:#4a4036}.lumine-msg.assistant{background:#322b24;border-color:#4a4036;color:#f6f1e6}}";
  document.head.appendChild(style);

  var launch = document.createElement("button");
  launch.id = "lumine-launch";
  launch.type = "button";
  launch.setAttribute("aria-expanded", "false");
  launch.setAttribute("aria-controls", "lumine-panel");
  launch.setAttribute("aria-label", "Ask Lumine, digital assistant of ID Luminescent Publishing");

  var launchLogo = document.createElement("img");
  launchLogo.src = "/brand/mark.jpg";
  launchLogo.alt = "";

  var launchText = document.createElement("span");
  launchText.textContent = "Ask";

  launch.appendChild(launchLogo);
  launch.appendChild(launchText);

  var panel = document.createElement("section");
  panel.id = "lumine-panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Lumine AI");

  var head = document.createElement("div");
  head.id = "lumine-head";
  var img = document.createElement("img");
  img.src = "/brand/mark.jpg";
  img.alt = "";
  var who = document.createElement("div");
  var name = document.createElement("strong");
  name.textContent = "Lumine AI";
  var role = document.createElement("span");
  role.textContent = "Digital assistant · ID Luminescent Publishing";
  who.appendChild(name);
  who.appendChild(role);
  var close = document.createElement("button");
  close.id = "lumine-close";
  close.type = "button";
  close.setAttribute("aria-label", "Close Lumine AI");
  close.textContent = "\u00d7";
  head.appendChild(img);
  head.appendChild(who);
  head.appendChild(close);

  var log = document.createElement("div");
  log.id = "lumine-log";
  var status = document.createElement("div");
  status.id = "lumine-status";
  status.setAttribute("role", "status");
  var form = document.createElement("form");
  form.id = "lumine-form";
  var input = document.createElement("input");
  input.id = "lumine-input";
  input.type = "text";
  input.maxLength = 800;
  input.placeholder = "Ask about our books or ideas";
  input.setAttribute("aria-label", "Message Lumine AI");
  var send = document.createElement("button");
  send.id = "lumine-send";
  send.type = "submit";
  send.textContent = "Send";
  form.appendChild(input);
  form.appendChild(send);
  panel.appendChild(head);
  panel.appendChild(log);
  panel.appendChild(status);
  panel.appendChild(form);
  document.body.appendChild(panel);
  document.body.appendChild(launch);

  function writeMessage(node, text) {
    node.textContent = "";
    var str = String(text || "");
    var re = /(https?:\/\/[^\s<>"']+|\/(?:books|notes|articles|newsletter|series)\/[^\s<>"']+)/g;
    var last = 0, match;
    while ((match = re.exec(str)) !== null) {
      if (match.index > last) node.appendChild(document.createTextNode(str.slice(last, match.index)));
      var raw = match[1];
      var trail = "";
      var end = raw.match(/[.,;:!?)\]]+$/);
      if (end) { trail = end[0]; raw = raw.slice(0, -trail.length); }
      var link = document.createElement("a");
      link.href = raw;
      link.textContent = raw.replace(/^https?:\/\/(?:www\.)?idluminescent\.co\.za/i, "") || raw;
      if (/^https?:\/\//i.test(raw) && raw.indexOf("idluminescent.co.za") === -1) {
        link.target = "_blank";
        link.rel = "noopener noreferrer";
      }
      node.appendChild(link);
      if (trail) node.appendChild(document.createTextNode(trail));
      last = match.index + match[1].length;
    }
    if (last < str.length) node.appendChild(document.createTextNode(str.slice(last)));
  }

  function copyText(text, button) {
    function done() {
      button.textContent = "Copied";
      window.setTimeout(function () { button.textContent = "Copy"; }, 1200);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { done(); });
      return;
    }
    var area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-999px";
    document.body.appendChild(area);
    area.select();
    try { document.execCommand("copy"); } catch (e) {}
    area.remove();
    done();
  }

  function copyButton(text) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "lumine-copy";
    button.textContent = "Copy";
    button.addEventListener("click", function () { copyText(text, button); });
    return button;
  }

  function addBubble(role, text) {
    var bubble = document.createElement("div");
    bubble.className = "lumine-msg " + role;
    writeMessage(bubble, text);
    log.appendChild(bubble);
    if (role === "assistant" && text) log.appendChild(copyButton(text));
    log.scrollTop = log.scrollHeight;
    return bubble;
  }

  function typeReply(text) {
    var bubble = addBubble("assistant", "");
    var words = text.match(/\S+(?:\s+|$)/g) || [];
    var index = 0;

    function step() {
      if (index >= words.length) {
        writeMessage(bubble, text);
        log.insertBefore(copyButton(text), bubble.nextSibling);
        history.push({ role: "assistant", content: text });
        saveHistory(history);
        busy = false;
        send.disabled = false;
        status.textContent = "";
        return;
      }
      bubble.textContent += words[index];
      log.scrollTop = log.scrollHeight;
      index += 1;
      window.setTimeout(step, 28);
    }

    step();
  }

    function step() {
      if (index >= words.length) {
        bubble.textContent = text;
        history.push({ role: "assistant", content: text });
        saveHistory(history);
        busy = false;
        send.disabled = false;
        status.textContent = "";
        return;
      }

      bubble.textContent += words[index];
      log.scrollTop = log.scrollHeight;
      index += 1;
      window.setTimeout(step, 28);
    }

    step();
  }

  addBubble("assistant", WELCOME);
  history.forEach(function (row) { addBubble(row.role, row.content); });

  function setOpen(open) {
    panel.classList.toggle("is-open", open);
    launch.setAttribute("aria-expanded", open ? "true" : "false");
    launch.setAttribute("aria-label", open ? "Lumine AI is open" : "Ask Lumine AI");
    if (open) input.focus();
  }

  launch.addEventListener("click", function () { setOpen(!panel.classList.contains("is-open")); });
  close.addEventListener("click", function () { setOpen(false); });

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var text = input.value.trim();
    if (!text || busy) return;
    input.value = "";
    addBubble("user", text);
    history.push({ role: "user", content: text });
    saveHistory(history);
    busy = true;
    send.disabled = true;
    status.textContent = "Thinking…";
    fetch("/api/lumine", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({ messages: history })
    }).then(function (response) {
      return response.json().then(function (data) {
        if (!response.ok) throw new Error((data && data.error) || "unavailable");
        return data;
      });
    }).then(function (data) {
      var reply = String(data && data.reply || "").trim();
      if (!reply) throw new Error("empty");
      status.textContent = "";
      typeReply(reply);
    }).catch(function () {
      busy = false;
      send.disabled = false;
      status.textContent = "";
      addBubble("assistant", "Lumine is not available just now. Please try again in a little while.");
    });
  });
})();
