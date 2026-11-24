(function cairnEditorialPreview() {
  "use strict";
  const main = document.querySelector("main");
  const header = document.querySelector("#mast");
  const dataKey = "cairn-editorial-preview-v1";
  const baseline = "before";
  const repo = "northstar/session-api";
  const path = "app/config.py";
  const samples = {
    before: {
      title: "Before the fix",
      ref: "main",
      sha: "032afc133c09e40b5f7bd299e5201440787eeb5e",
      digest:
        "ff71e781ebf3c36f890c0a7586e0f08303fa3f99d7c7d2d15331f7be29f1546d",
      value: "False",
    },
    after: {
      title: "After the fix",
      ref: "fix/secure-cookie",
      sha: "888952e1ac39c63a15754c1e2375350c452cbfae",
      digest:
        "fcffedb90c7702e034a7b2518a964fa8804244477e1431d6c82957c54263f22f",
      value: "True",
    },
    dynamic: {
      title: "Runtime-selected setting",
      ref: "config/from-env",
      sha: "7a413cafc9a2bbe7ba452f8d1089996a63b401ba",
      digest:
        "7980e1abefb9a88643ced24fc56f27ae6c9307d3e1cebed375326fcae2073684",
      value: "secure_from_env",
    },
    moved: {
      title: "Original path missing",
      ref: "refactor/settings",
      sha: "68554e7bc041521fcfa1ba0a9f93d065164eec05",
      digest:
        "1f8e5d4b53cbe853f6e9861e406c736880430ff3b97fa3d8db28aec727b3fb72",
      value: "True",
    },
  };
  const initial = {
    provider: "",
    connected: false,
    source: "github",
    revision: baseline,
    completed: [],
    turns: {},
    retests: {},
  };
  let state = { ...initial };
  try {
    state = {
      ...initial,
      ...JSON.parse(sessionStorage.getItem(dataKey) || "{}"),
    };
  } catch {
    /* Private-window storage can be unavailable. */
  }
  const save = () => {
    try {
      sessionStorage.setItem(dataKey, JSON.stringify(state));
    } catch {
      /* Keep this preview usable in memory. */
    }
  };
  const esc = (v) =>
    String(v).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const arrow = '<span class="arrow" aria-hidden="true">↗</span>';
  const button = (label, route, type = "primary") =>
    `<a class="button ${type}" href="#${route}">${label}</a>`;
  const jump = (route) => {
    location.hash = route;
  };
  const mark =
    '<svg class="mark" viewBox="0 0 30 32" aria-hidden="true"><path d="M14 1h10l3 8H11zM5 12h18l3 8H2zM5 23h20l5 8H0z"/></svg>';
  const section = (content, tag = "") =>
    `<div class="wrap flow ${tag}">${content}</div>`;
  const bread = (...items) =>
    `<nav class="trail" aria-label="Breadcrumb">${items.map((s, i) => `${i ? '<span aria-hidden="true">/</span>' : ""}${s}`).join("")}</nav>`;
  const wsLink = '<a href="#workspace">Workspace</a>';
  const source = () => (state.source === "upload" ? "upload" : "github");
  const keyFor = (kind, id) => `${kind}/${id}`;
  const short = (value) => value.slice(0, 8);
  const identifier = (kind, id) =>
    kind === "upload" ? samples[id].digest : samples[id].sha;
  const idLabel = (kind) => (kind === "upload" ? "Snapshot" : "Commit");
  const badge = (kind, id) =>
    `<code class="rev" title="${identifier(kind, id)}">${short(identifier(kind, id))}</code>`;
  const revLine = (kind, id) =>
    `<div class="revision"><strong>${kind === "upload" ? "Session API snapshot" : repo}</strong><span>${idLabel(kind)}</span>${badge(kind, id)}</div>`;
  const start = (intent) =>
    state.provider
      ? intent === "verify"
        ? "verify"
        : "workspace"
      : `signin/${intent}`;
  const choices = (items, selected, kind) =>
    items
      .map(
        (id) =>
          `<option value="${id}" ${selected === id ? "selected" : ""}>${samples[id].title} · ${short(identifier(kind, id))}</option>`,
      )
      .join("");
  const coverage = `<dl class="coverage-list"><div><dt>Python</dt><dd>Literal Flask session cookie settings and TLS verification options in supported Requests calls.</dd></div><div><dt>JavaScript &amp; TypeScript</dt><dd>Express session cookie options in recognized source patterns.</dd></div><div><dt>Repository files</dt><dd>Operational environment filenames and private key material markers in bounded text files.</dd></div><div><dt>Dependencies</dt><dd>Known advisories for exact PyPI pins and supported npm lockfiles when advisory data is available.</dd></div></dl>`;
  const coverageLimits =
    "Cairn can leave dynamic values, unsupported frameworks and deployment settings unresolved. Each result lists what was checked and what was skipped.";
  function headerFor(route) {
    const publicPage = ["home", "coverage", "signin"].includes(route);
    const brand = `<a class="brand" aria-label="Cairn home" href="#home">${mark}cairn</a>`;
    const links = publicPage
      ? `<a class="optional" href="#coverage">Coverage</a><a href="#finding/github/before">Example report</a>${button(state.provider ? "Workspace" : "Sign in", start("audit"), "dark compact")}`
      : `<a class="optional" href="#coverage">Supported checks</a><a href="#workspace">Workspace</a>`;
    header.innerHTML = `<div class="mast-inner"><div class="nav-group">${brand}${publicPage ? "" : '<span class="divider" aria-hidden="true"></span><span class="nav-note">Example workspace</span>'}</div><nav class="nav" aria-label="Main">${links}</nav></div>`;
  }

  function exampleComparison(id) {
    const confirmed = id === "after";
    const candidate = confirmed ? "after" : "dynamic";
    return `<div class="compare-pair">
        <div class="compare-side original">
          <p class="revision-tag">Original revision <code>${short(samples.before.sha)}</code></p>
          <p class="setting-value"><span aria-hidden="true" class="value-symbol">−</span>Off</p>
          <p class="setting-meaning">The source disables the Secure cookie flag.</p>
          <a href="#finding/github/before">Read the finding ${arrow}</a>
        </div>
        <div class="compare-side changed" data-state="${candidate}">
          <p class="revision-tag">Changed revision <code>${short(samples[candidate].sha)}</code></p>
          <p class="setting-value"><span aria-hidden="true" class="value-symbol">${confirmed ? "+" : "?"}</span>${confirmed ? "On" : "Unknown"}</p>
          <p class="setting-meaning">${confirmed ? "The revised code requires HTTPS for this cookie." : "The setting now reads a variable whose value is unavailable."}</p>
          <a href="#outcome/github/${candidate}">Read the retest ${arrow}</a>
        </div>
      </div>
      <div class="case-verdict"><strong>${confirmed ? "Source change confirmed" : "Retest inconclusive"}</strong>
      <span>${confirmed ? "The deployed cookie still needs a separate check." : "Cairn needs the effective configuration to settle this finding."}</span></div>`;
  }

  function home() {
    return `<section class="wrap opening" aria-labelledby="home-title">
      <div class="hero-copy"><div class="intro-heading"><p class="product-purpose">Application security review</p>
      <h1 id="home-title">Did the fix work?</h1></div>
      <div class="intro-actions"><p>Audit your repository, inspect the evidence behind a finding, and check it again after a fix.</p>
      <div class="actions">${button("Audit code", start("audit"))}<a class="text-link" href="#${start("verify")}">Verify a finding ${arrow}</a></div></div></div>
      <section class="review-example" aria-labelledby="case-title">
        <div class="case-heading"><div><p class="case-byline">Example retest <span aria-hidden="true">/</span> <span>${repo}</span></p>
        <h2 id="case-title">Require HTTPS for session cookies</h2></div>
        <label class="candidate-choice" for="example-candidate">Compare the original with
          <select id="example-candidate"><option value="after">The proposed fix</option><option value="dynamic">A runtime setting</option></select>
        </label></div>
        <div id="public-evidence" aria-live="polite">${exampleComparison("after")}</div>
      </section>
    </section>
    <section class="wrap scope-spread"><div><h2>What Cairn checks</h2><p>See which parts of your application the static checks can assess before submitting a revision.</p><a class="text-link" href="#coverage">Coverage and limits ${arrow}</a></div>${coverage}</section>
    <section class="start-strip"><div class="wrap start-inner"><h2>Review your revision.</h2><div class="actions">${button("Audit code", start("audit"))}<a class="text-link" href="#${start("verify")}">Verify a finding ${arrow}</a></div></div></section>`;
  }

  function signIn(intent) {
    return section(
      `<h1>Open your private workspace</h1><p class="lead">${intent === "verify" ? "Continue to verify a finding against a revision." : "Continue to choose a revision for your first audit."}</p><div class="panel"><p>Design preview. These choices demonstrate sign-in with a sample account. No provider is contacted.</p><div class="actions"><button class="button dark" data-provider="GitHub">Continue with GitHub</button><button class="button secondary" data-provider="Google">Continue with Google</button></div></div>`,
      "narrow",
    );
  }
  function workspace() {
    const records = state.completed;
    return section(
      `<h1>Your workspace</h1>${records.length === 0 ? `<p class="lead">You haven’t run an audit yet. Choose a repository revision or a source snapshot to start.</p>` : '<p class="lead">Reopen a saved example audit or choose another revision.</p>'}<div class="actions">${button("Audit code", "intake")}<a class="text-link" href="#verify">Verify a finding</a></div>${records.length ? `<h2>Saved audits</h2>${records.map(({ kind, id }) => `<a class="audit-row" href="#result/${kind}/${id}"><span><strong>${samples[id].title}</strong><small>${idLabel(kind)} ${short(identifier(kind, id))}</small></span>${arrow}</a>`).join("")}` : ""}`,
      "narrow",
    );
  }
  function intake() {
    return section(
      `${bread(wsLink, "Audit code")}<h1>Choose your source</h1><p class="lead">Audit a pinned GitHub revision or a snapshot from your machine.</p><form id="source-form"><fieldset class="panel"><legend>Source for this audit</legend><label class="choice"><input type="radio" name="source" value="github" ${source() === "github" ? "checked" : ""}>GitHub repository</label><label class="choice"><input type="radio" name="source" value="upload" ${source() === "upload" ? "checked" : ""}>Uploaded snapshot (.tar.gz)</label></fieldset><h2>Supported checks</h2>${coverage}<p class="field-hint">${coverageLimits}</p><div class="actions"><button class="button primary">Choose revision</button></div></form>`,
    );
  }
  function revision() {
    const kind = source();
    if (kind === "github" && state.provider === "Google" && !state.connected)
      return section(
        `${bread(wsLink, "Audit code", "GitHub access")}<h1>Connect a repository</h1><p class="lead">You signed in with Google. Connect GitHub to select a repository for this audit, or use a snapshot.</p><p class="small">The preview connects an example repository locally.</p><div class="actions"><button class="button primary" id="connect">Connect example GitHub repository</button>${button("Use a snapshot", "revision/upload", "secondary")}</div>`,
        "narrow",
      );
    return section(
      `${bread(wsLink, '<a href="#intake">Audit code</a>', "Revision")}<h1>${kind === "upload" ? "Select a snapshot" : "Pin a revision"}</h1><p class="lead">${kind === "upload" ? "The audit will identify the archive contents by digest." : "The audit will use the selected commit even if the branch changes."}</p><form id="revision-form"><div class="panel">${kind === "github" ? `<label class="form-label" for="repo">Repository</label><select id="repo"><option>${repo}</option></select>` : `<p><strong>Source archive</strong></p><p>The preview offers recorded sample archives. Your files stay on your machine.</p>`}<label class="form-label" for="revision">${kind === "github" ? "Example revision" : "Example archive"}</label><select id="revision">${choices(["before", "after", "dynamic"], state.revision, kind)}</select><p id="revision-label" class="field-hint"></p></div><p class="small">Design preview · replays an example audit. No scan or repository request is started.</p><div class="actions"><button class="button primary">Run audit</button></div></form>`,
      "narrow",
    );
  }
  function processing(kind, id) {
    return section(
      `${bread(wsLink, "Audit code", "Processing")}<h1>Preparing your result</h1>${revLine(kind, id)}<p class="lead">Replaying the recorded audit for this revision.</p><ol class="steps"><li>Source identified</li><li>Load check outcomes</li><li>Open the saved report</li></ol><p role="status" class="live" id="progress-status">Source identified.</p>`,
      "narrow",
    );
  }
  function reportCoverage(id) {
    const partial = id === "dynamic";
    return `<details class="details-block"><summary>Coverage and skipped inputs</summary><p>Two files in this snapshot. ${partial ? "Three checks completed, one had partial coverage and two were skipped." : "Four checks completed and two were skipped."} No check failed.</p><ul><li>Operational environment filenames, Python Requests TLS options and private key markers were checked.</li><li>Flask cookie options · ${partial ? "partial. The value on line 3 comes from a variable." : "assessed."}</li><li>Express cookie options · skipped. The snapshot contains no JavaScript or TypeScript source.</li><li>Dependency advisories · skipped. <code>requirements.txt</code> contains an unpinned Flask dependency.</li></ul></details>`;
  }
  function result(kind, id) {
    const flagged = id === "before",
      unknown = id === "dynamic";
    const headline = flagged
      ? "One potential issue"
      : unknown
        ? "Cookie setting unresolved"
        : "No findings in completed checks";
    return section(
      `${bread(wsLink, "Audit result")}<span class="kicker">Example audit · processing completed</span><h1>${headline}</h1>${revLine(kind, id)}<p class="lead">${flagged ? "The Flask cookie check found an explicit setting to review." : unknown ? "The cookie setting comes from a variable. The check could not establish its value." : "Four completed static checks raised no findings. Two checks were skipped. Deployment settings remain outside this audit."}</p>${flagged ? `<a class="audit-row" href="#finding/${kind}/${id}"><span><strong>Session cookie Secure is disabled</strong><small>Static finding · ${path}:3</small></span><span>Open finding ${arrow}</span></a>` : ""}${reportCoverage(id)}${!flagged ? `<div class="actions">${button("Choose another revision", "intake", "secondary")}</div>` : ""}`,
      "narrow",
    );
  }
  function excerpt(id, where = path) {
    const value = samples[id].value;
    return `<div class="excerpt" data-revision="${id}"><div class="file-head"><span>${where}</span><span class="eid">${id === "dynamic" ? "Partial check" : "Evidence e-01"}</span></div><div class="code-scroll" tabindex="0" role="region" aria-label="Source excerpt, horizontally scrollable"><div class="code-line"><span class="num">1</span><code>from flask import Flask</code></div><div class="code-line"><span class="num">2</span><code>app = Flask(__name__)</code></div><div class="code-line hit"><span class="num">3</span><code>app.config["SESSION_COOKIE_SECURE"] = <b class="${value === "True" ? "lit-true" : "literal"}">${value}</b></code></div></div></div>`;
  }
  function answer(question) {
    const query = question
      .trim()
      .toLowerCase()
      .replace(/[?!.]+$/, "");
    if (
      [
        "why was this flagged",
        "what triggered this finding",
        "which line raised this finding",
        "where is the evidence",
      ].includes(query)
    )
      return {
        text: "Line 3 assigns False to SESSION_COOKIE_SECURE. That literal is what triggered the Flask check.",
        cite: true,
      };
    if (
      [
        "is this active in production",
        "was deployment checked",
        "does this apply to production",
      ].includes(query)
    )
      return {
        text: "This revision records a source setting. To determine the deployed behavior, supply the effective production configuration or an observed cookie header.",
        cite: true,
      };
    if (
      [
        "how do i fix this",
        "what should i change",
        "what should i check next",
      ].includes(query)
    )
      return {
        text: "Review the production cookie configuration, then retest the changed revision. Line 3 is the baseline for comparison.",
        cite: true,
      };
    if (/\b(approved|approver|reviewed)\b/.test(query))
      return {
        text: "Attributing approval needs evidence from the pull request or review history. This audit records source and check outcomes.",
        cite: false,
      };
    return {
      text: "This example can answer questions about the recorded cookie assignment. A conclusion about another file or running service needs evidence from that file or deployment.",
      cite: false,
    };
  }
  function finding(kind) {
    const id = baseline,
      key = keyFor(kind, id),
      thread = state.turns[key] || [];
    const retest = state.retests[key];
    return `<div class="wrap report">${bread('<a href="#workspace">Workspace</a>', `<a href="#result/${kind}/${id}">Audit result</a>`, "Finding")}<div class="report-top"><div><div class="finding-class"><span class="kicker">Potential issue</span><span class="rule-ref">SRC-FLASK-COOKIE</span></div><h1>Session cookie Secure is disabled</h1>${revLine(kind, id)}<p class="conclusion">The source sets the cookie’s <code>Secure</code> option to <code>False</code>. A deployment override could change what users receive.</p></div><aside class="step-aside"><h2>Revision history</h2>
      <ol class="revision-rail"><li><span>Original observation</span>${badge(kind, id)}</li><li><span>${retest ? "Latest retest" : "No retest yet"}</span>${retest ? badge(kind, candidateId(retest)) : ""}</li></ol>${button("Retest this finding", `retest/${kind}`)}${retest ? `<p class="saved-retest"><strong>${outcomes[retest][0]}</strong><br><a class="text-link" href="#outcome/${kind}/${retest}">Open saved retest</a></p>` : ""}</aside></div><div class="evidence-grid"><section id="recorded-line"><div class="row-head"><h2>Source evidence</h2><span class="meta">Static analysis</span></div>${excerpt(id)}<p class="caption"><strong>Evidence limit</strong> Line 3 records the source setting. Production configuration and cookie headers were outside this audit.</p><details class="details-block"><summary>Revision and check details</summary><p>${idLabel(kind)} <code>${identifier(kind, id)}</code></p><p>Rule <code>SRC-FLASK-COOKIE</code> v1.0 · analyzer <code>cairn-static/1.1.0</code>. Example project, based on a recorded local scan.</p></details></section><aside class="qna"><h2>Ask about this finding</h2><p class="intro">Answers use the evidence saved with this revision.</p><button class="prompt" data-question="Why was this flagged?">Why was this flagged?</button><details id="question-box"><summary>Ask a follow-up</summary><form id="question-form"><label class="form-label" for="question">Your question</label><textarea id="question" maxlength="400" required></textarea><button class="button secondary compact" type="submit">Ask question</button></form></details><div id="thread" aria-live="polite">${thread
        .map((q) => {
          const a = answer(q);
          return `<div class="turn"><strong>${esc(q)}</strong>${a.text}${a.cite ? '<a href="#recorded-line">app/config.py · line 3</a>' : ""}</div>`;
        })
        .join("")}</div></aside></div></div>`;
  }
  function retest(kind) {
    return section(
      `${bread(wsLink, `<a href="#finding/${kind}/before">Finding</a>`, "Retest")}<h1>Retest this finding</h1><p class="lead">Compare the original cookie setting with the same file and rule on a changed revision.</p><form id="retest-form"><div class="panel"><strong>Original revision</strong>${revLine(kind, baseline)}<p class="field-hint">${path} · line 3</p><label for="candidate" class="form-label">Changed ${kind === "upload" ? "snapshot" : "revision"} from the example project</label><select id="candidate">${choices(["after", "dynamic", "moved"], "after", kind)}<option value="failed">Check failed · example state</option><option value="unstarted">Job never started · example state</option></select></div><button class="button primary">Run retest</button></form>`,
      "narrow",
    );
  }
  const outcomes = {
    after: [
      "Source change confirmed",
      "The same check observed True at the original path in the changed revision. The static issue is no longer present on that line. Deployment behavior remains unverified.",
    ],
    dynamic: [
      "Retest inconclusive",
      "The path was present, but line 3 now reads a variable. Its effective value is missing.",
    ],
    moved: [
      "Original file missing",
      "The changed snapshot has no app/config.py. A file at tool/settings.py contains a similar setting, but this review has no confirmed rename. The original finding remains unresolved.",
    ],
    failed: [
      "Check failed",
      "The candidate was selected, but the check failed before it returned an observation. Retry the retest to obtain evidence.",
    ],
    unstarted: [
      "Retest never started",
      "The candidate was selected. No worker started the job and no candidate evidence was collected. Retry when the worker is available.",
    ],
  };
  const candidateId = (variant) =>
    Object.hasOwn(samples, variant) ? variant : "after";
  function summary(kind, variant) {
    const id = candidateId(variant);
    return `### Cairn retest · Flask session cookie\n\n- Original ${idLabel(kind).toLowerCase()}: \`${identifier(kind, baseline)}\` · \`${path}:3\` set \`SESSION_COOKIE_SECURE=False\`.\n- Changed ${idLabel(kind).toLowerCase()}: \`${identifier(kind, id)}\` · ${variant === "after" ? "\`app/config.py:3\` set \`SESSION_COOKIE_SECURE=True\`." : outcomes[variant][1]}\n- Outcome: ${outcomes[variant][0]}.\n- Scope: static source only. Production cookie behavior was not checked.\n\nExample audit from the Cairn design preview.`;
  }
  function outcome(kind, variant) {
    const id = candidateId(variant),
      [title, conclusion] = outcomes[variant];
    return section(
      `${bread(wsLink, `<a href="#finding/${kind}/before">Finding</a>`, "Retest result")}<span class="kicker">Example retest</span><h1>${title}</h1><p class="lead">${conclusion}</p><div class="diffs"><div><h2>Original revision</h2>${revLine(kind, baseline)}${excerpt(baseline)}</div><div><h2>Changed revision</h2>${revLine(kind, id)}${["after", "dynamic"].includes(variant) ? excerpt(id) : `<p class="panel">${variant === "moved" ? "No confirmed evidence at the original path." : "No observation recorded."}</p>`}</div></div><div class="foot-actions"><button id="copy-pr" class="button dark">Copy PR summary</button>${button(variant === "failed" || variant === "unstarted" ? "Retry retest" : "Choose another revision", `retest/${kind}`, "secondary")}</div><span id="copy-status" class="status" role="status"></span><details id="pr-text" class="details-block"><summary>Read Markdown summary</summary><pre class="pr">${esc(summary(kind, variant))}</pre></details>`,
    );
  }
  function verify() {
    return section(
      `${bread(wsLink, "Verify a finding")}<h1>Verify a finding</h1><p class="lead">Start with a reported assertion. Select the exact statement Cairn can check against the example revision.</p><form id="verify-form"><div class="panel"><label class="form-label" for="statement">Statement to check</label><select id="statement"><option value="cookie">app/config.py sets SESSION_COOKIE_SECURE to False</option><option value="other">My assertion concerns something else</option></select>${revLine("github", baseline)}</div><button class="button primary">Check statement</button></form><div id="verified" aria-live="polite"></div>`,
      "narrow",
    );
  }
  function copyFallback() {
    const box = document.querySelector("#pr-text");
    box.open = true;
    const range = document.createRange();
    range.selectNodeContents(box.querySelector("pre"));
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    document.querySelector("#copy-status").textContent =
      "Markdown selected. Use your device’s Copy command.";
  }
  let timer;
  function render(resetFocus = true) {
    clearTimeout(timer);
    const [route = "home", part = "", variant = ""] = (
      location.hash.slice(1) || "home"
    ).split("/");
    const kind = part === "upload" ? "upload" : "github";
    const id = Object.hasOwn(samples, variant) ? variant : baseline;
    const intent = part === "verify" ? "verify" : "audit";
    headerFor(route);
    let content;
    switch (route) {
      case "home":
        content = home();
        break;
      case "signin":
        content = signIn(intent);
        break;
      case "workspace":
        content = workspace();
        break;
      case "intake":
        content = intake();
        break;
      case "revision":
        if (part === "upload") {
          state.source = "upload";
          save();
        }
        content = revision();
        break;
      case "processing":
        content = processing(kind, id);
        break;
      case "result":
        content = result(kind, id);
        break;
      case "finding":
        content = finding(kind);
        break;
      case "retest":
        content = retest(kind);
        break;
      case "outcome":
        content = outcome(
          kind,
          Object.hasOwn(outcomes, variant) ? variant : "after",
        );
        break;
      case "verify":
        content = verify();
        break;
      case "coverage":
        content = section(
          `<h1>Supported checks</h1><p class="lead">Six static checks cover these specific source patterns.</p>${coverage}<p class="field-hint">${coverageLimits}</p><div class="actions">${button("Audit code", start("audit"))}</div>`,
        );
        break;
      default:
        content = home();
    }
    document.body.dataset.view = route;
    main.innerHTML = content;
    const exampleCandidate = main.querySelector("#example-candidate");
    exampleCandidate?.addEventListener("change", () => {
      main.querySelector("#public-evidence").innerHTML = exampleComparison(
        exampleCandidate.value,
      );
    });
    document.title = `${main.querySelector("h1")?.textContent || "Preview"} · Cairn`;
    if (resetFocus) {
      window.scrollTo(0, 0);
      main.focus({ preventScroll: true });
    }
    main.querySelectorAll("[data-provider]").forEach(
      (b) =>
        (b.onclick = () => {
          state.provider = b.dataset.provider;
          state.connected = state.provider === "GitHub";
          save();
          jump(intent === "verify" ? "verify" : "workspace");
        }),
    );
    const on = (selector, event, fn) =>
      main.querySelector(selector)?.addEventListener(event, fn);
    on("#source-form", "submit", (e) => {
      e.preventDefault();
      state.source = new FormData(e.currentTarget).get("source");
      state.revision = baseline;
      save();
      jump("revision");
    });
    on("#connect", "click", () => {
      state.connected = true;
      save();
      render();
    });
    function updateRevision() {
      const select = main.querySelector("#revision");
      if (!select) return;
      const val = select.value,
        kind = source();
      main.querySelector("#revision-label").innerHTML =
        `${kind === "upload" ? "Snapshot digest" : "Branch " + esc(samples[val].ref) + " · pinned commit"} <code>${identifier(kind, val)}</code>`;
    }
    updateRevision();
    on("#revision", "change", updateRevision);
    on("#revision-form", "submit", (e) => {
      e.preventDefault();
      state.revision = main.querySelector("#revision").value;
      save();
      jump(`processing/${source()}/${state.revision}`);
    });
    if (route === "processing") {
      timer = setTimeout(() => {
        document.querySelector("#progress-status").textContent =
          "Check outcomes loaded.";
        timer = setTimeout(() => {
          if (!state.completed.some((r) => r.kind === kind && r.id === id))
            state.completed.unshift({ kind, id });
          save();
          location.replace(`#result/${kind}/${id}`);
        }, 850);
      }, 500);
    }
    function ask(q) {
      const trimmed = q.trim();
      if (!trimmed) return;
      const key = keyFor(kind, baseline);
      state.turns[key] = [...(state.turns[key] || []), trimmed].slice(-20);
      save();
      const thread = main.querySelector("#thread"),
        last = document.createElement("div"),
        a = answer(trimmed);
      last.className = "turn";
      last.innerHTML = `<strong>${esc(trimmed)}</strong>${a.text}${a.cite ? '<a href="#recorded-line">app/config.py · line 3</a>' : ""}`;
      thread.append(last);
    }
    on("[data-question]", "click", (e) =>
      ask(e.currentTarget.dataset.question),
    );
    on("#question-form", "submit", (e) => {
      e.preventDefault();
      const q = main.querySelector("#question");
      ask(q.value);
      q.value = "";
    });
    on("#retest-form", "submit", (e) => {
      e.preventDefault();
      const v = main.querySelector("#candidate").value;
      state.retests[keyFor(kind, baseline)] = v;
      save();
      jump(`outcome/${kind}/${v}`);
    });
    on("#copy-pr", "click", async () => {
      try {
        await navigator.clipboard.writeText(summary(kind, variant));
        main.querySelector("#copy-status").textContent = "Markdown copied.";
      } catch {
        copyFallback();
      }
    });
    on("#verify-form", "submit", (e) => {
      e.preventDefault();
      const matches = main.querySelector("#statement").value === "cookie";
      main.querySelector("#verified").innerHTML = matches
        ? `<h2>Source supports this statement</h2><p>The line assigns False to the named setting. Production cookie behavior remains unverified.</p>${excerpt(baseline)}${button("Open example finding", "finding/github/before", "secondary")}`
        : `<h2>Outside the supported check</h2><p>Choose a rule and target that address your assertion. The cookie observation cannot establish a different claim.</p>`;
    });
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest('a[href="#home"]') && location.hash === "#home") {
      e.preventDefault();
      window.scrollTo(0, 0);
      main.focus({ preventScroll: true });
      return;
    }
    const local = e.target.closest('a[href="#main"],a[href="#recorded-line"]');
    if (!local) return;
    e.preventDefault();
    const target = document.querySelector(local.getAttribute("href"));
    if (target) {
      target.tabIndex = -1;
      target.focus();
      target.scrollIntoView({ block: "start" });
    }
  });
  window.addEventListener("hashchange", () => render());
  render(false);
})();
