(function () {
  "use strict";

  const STORAGE_KEY_CHECKLIST = "calc_subrede_checklist_v1";
  const STORAGE_KEY_THEME = "calc_subrede_theme_v1";
  const MAX_SUBNET_ROWS = 64;

  const PHASE_LABELS = {
    pre: "Pré-manutenção",
    exec: "Execução",
    post: "Pós-manutenção"
  };

  const PHASE_ORDER = ["pre", "exec", "post"];

  const DEFAULT_ITEMS = [
    { id: "d1", phase: "pre", text: "Janela de manutenção aprovada e comunicada aos envolvidos", done: false },
    { id: "d2", phase: "pre", text: "Backup atual da configuração salvo fora do equipamento", done: false },
    { id: "d3", phase: "pre", text: "Plano de rollback validado e acessível localmente", done: false },
    { id: "d4", phase: "pre", text: "Estado inicial de links, rotas, serviços e alertas registrado", done: false },
    { id: "d5", phase: "pre", text: "Acesso fora de banda (console, IPMI ou iDRAC) testado", done: false },
    { id: "d6", phase: "exec", text: "Alimentação elétrica e redundância de links verificadas", done: false },
    { id: "d7", phase: "exec", text: "Alteração executada conforme procedimento previsto", done: false },
    { id: "d8", phase: "exec", text: "Logs do sistema e contadores de interface inspecionados", done: false },
    { id: "d9", phase: "post", text: "Testes de conectividade (ping, gateway e rotas) concluídos", done: false },
    { id: "d10", phase: "post", text: "Resolução DNS e serviços dependentes validados", done: false },
    { id: "d11", phase: "post", text: "Monitoramento ativo sem novos alertas por 15 minutos", done: false },
    { id: "d12", phase: "post", text: "Evidências registradas e encerramento comunicado", done: false }
  ];

  // Utilitário seguro para limpar filhos de um elemento sem usar innerHTML.
  function clearChildren(el) {
    while (el.firstChild) {
      el.removeChild(el.firstChild);
    }
  }

  function createEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) {
      el.className = className;
    }
    if (text !== undefined) {
      el.textContent = text;
    }
    return el;
  }

  function formatIntPt(value) {
    return value.toLocaleString("pt-BR");
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.left = "-9999px";
      document.body.appendChild(area);
      area.select();
      try {
        const ok = document.execCommand("copy");
        document.body.removeChild(area);
        if (ok) {
          resolve();
        } else {
          reject(new Error("Cópia não permitida"));
        }
      } catch (err) {
        document.body.removeChild(area);
        reject(err);
      }
    });
  }

  // ---- Tema ----
  const themeToggleBtn = document.getElementById("theme-toggle");
  const themeToggleLabel = document.getElementById("theme-toggle-label");

  function applyTheme(theme) {
    const isDark = theme === "dark";
    if (isDark) {
      document.documentElement.setAttribute("data-theme", "dark");
      if (themeToggleLabel) {
        themeToggleLabel.textContent = "Tema claro";
      }
      themeToggleBtn.setAttribute("aria-pressed", "true");
    } else {
      document.documentElement.removeAttribute("data-theme");
      if (themeToggleLabel) {
        themeToggleLabel.textContent = "Tema escuro";
      }
      themeToggleBtn.setAttribute("aria-pressed", "false");
    }
  }

  function initTheme() {
    let saved = "light";
    try {
      saved = localStorage.getItem(STORAGE_KEY_THEME) || "light";
    } catch (_) {
      saved = "light";
    }
    applyTheme(saved);
    themeToggleBtn.addEventListener("click", function () {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(next);
      try {
        localStorage.setItem(STORAGE_KEY_THEME, next);
      } catch (_) {
        // Ignora falha de armazenamento em navegação restrita.
      }
    });
  }

  // ---- Abas ----
  const tabCalcBtn = document.getElementById("tab-btn-calc");
  const tabChecklistBtn = document.getElementById("tab-btn-checklist");
  const panelCalc = document.getElementById("panel-calc");
  const panelChecklist = document.getElementById("panel-checklist");

  function switchTab(target) {
    const showCalc = target === "calc";
    tabCalcBtn.classList.toggle("is-active", showCalc);
    tabCalcBtn.setAttribute("aria-selected", String(showCalc));
    panelCalc.hidden = !showCalc;

    tabChecklistBtn.classList.toggle("is-active", !showCalc);
    tabChecklistBtn.setAttribute("aria-selected", String(!showCalc));
    panelChecklist.hidden = showCalc;
  }

  tabCalcBtn.addEventListener("click", function () {
    switchTab("calc");
  });

  tabChecklistBtn.addEventListener("click", function () {
    switchTab("checklist");
  });

  // ---- Matemática IPv4 / CIDR (unsigned 32 bits) ----
  function octetsToInt(octets) {
    return (
      ((octets[0] << 24) |
        (octets[1] << 16) |
        (octets[2] << 8) |
        octets[3]) >>>
      0
    );
  }

  function intToIp(num) {
    return [
      (num >>> 24) & 255,
      (num >>> 16) & 255,
      (num >>> 8) & 255,
      num & 255
    ].join(".");
  }

  function prefixToMask(prefix) {
    if (prefix === 0) {
      return 0;
    }
    return (0xffffffff << (32 - prefix)) >>> 0;
  }

  function intToBinary32(num) {
    return (num >>> 0).toString(2).padStart(32, "0");
  }

  function parseOctets(ipText) {
    const parts = ipText.split(".");
    if (parts.length !== 4) {
      return null;
    }
    const octets = [];
    for (let i = 0; i < 4; i++) {
      const part = parts[i];
      if (!/^\d{1,3}$/.test(part)) {
        return null;
      }
      if (part.length > 1 && part[0] === "0") {
        return null;
      }
      const value = Number(part);
      if (value < 0 || value > 255) {
        return null;
      }
      octets.push(value);
    }
    return octets;
  }

  function parseInput(rawText, fallbackPrefix) {
    const trimmed = rawText.trim();
    if (!trimmed) {
      return { error: "Informe um endereço IPv4 (exemplo: 192.168.10.14/24)." };
    }
    if (trimmed.indexOf("/") !== -1) {
      const pieces = trimmed.split("/");
      if (pieces.length !== 2) {
        return { error: "Formato CIDR inválido. Use endereço/prefixo (exemplo: 192.168.10.14/24)." };
      }
      const ipPart = pieces[0].trim();
      const prefixPart = pieces[1].trim();
      const octets = parseOctets(ipPart);
      if (!octets) {
        return { error: "Endereço IPv4 inválido. Use quatro octetos decimais de 0 a 255." };
      }
      if (!/^\d{1,2}$/.test(prefixPart)) {
        return { error: "Prefixo CIDR inválido. Informe um número inteiro entre 0 e 32." };
      }
      const prefix = Number(prefixPart);
      if (prefix < 0 || prefix > 32) {
        return { error: "Prefixo CIDR fora da faixa permitida (/0 a /32)." };
      }
      return { octets: octets, prefix: prefix, hasInlinePrefix: true };
    }

    const octets = parseOctets(trimmed);
    if (!octets) {
      return { error: "Endereço IPv4 inválido. Use quatro octetos decimais de 0 a 255." };
    }
    return { octets: octets, prefix: fallbackPrefix, hasInlinePrefix: false };
  }

  function inCidr(ipInt, baseInt, prefix) {
    const mask = prefixToMask(prefix);
    return ((ipInt & mask) >>> 0) === ((baseInt & mask) >>> 0);
  }

  function getIpClass(ipInt) {
    const first = (ipInt >>> 24) & 255;
    if (first <= 127) {
      return "Classe A";
    }
    if (first <= 191) {
      return "Classe B";
    }
    if (first <= 223) {
      return "Classe C";
    }
    if (first <= 239) {
      return "Classe D (Multicast)";
    }
    return "Classe E (Reservada)";
  }

  const SPECIAL_SCOPES = [
    { ip: [0, 0, 0, 0], prefix: 8, label: "Esta rede / não especificada (RFC 1122)" },
    { ip: [10, 0, 0, 0], prefix: 8, label: "Privada (RFC 1918)" },
    { ip: [100, 64, 0, 0], prefix: 10, label: "CGNAT / espaço compartilhado (RFC 6598)" },
    { ip: [127, 0, 0, 0], prefix: 8, label: "Loopback (RFC 1122)" },
    { ip: [169, 254, 0, 0], prefix: 16, label: "Link-local (RFC 3927)" },
    { ip: [172, 16, 0, 0], prefix: 12, label: "Privada (RFC 1918)" },
    { ip: [192, 0, 0, 0], prefix: 24, label: "Atribuição de protocolo IETF (RFC 6890)" },
    { ip: [192, 0, 2, 0], prefix: 24, label: "Documentação — TEST-NET-1 (RFC 5737)" },
    { ip: [192, 168, 0, 0], prefix: 16, label: "Privada (RFC 1918)" },
    { ip: [198, 18, 0, 0], prefix: 15, label: "Benchmark / testes (RFC 2544)" },
    { ip: [198, 51, 100, 0], prefix: 24, label: "Documentação — TEST-NET-2 (RFC 5737)" },
    { ip: [203, 0, 113, 0], prefix: 24, label: "Documentação — TEST-NET-3 (RFC 5737)" },
    { ip: [224, 0, 0, 0], prefix: 4, label: "Multicast (RFC 5771)" },
    { ip: [255, 255, 255, 255], prefix: 32, label: "Broadcast limitado (RFC 919)" },
    { ip: [240, 0, 0, 0], prefix: 4, label: "Reservada para uso futuro (RFC 1112)" }
  ].map(function (entry) {
    return {
      baseInt: octetsToInt(entry.ip),
      prefix: entry.prefix,
      label: entry.label
    };
  });

  function getScope(ipInt) {
    for (let i = 0; i < SPECIAL_SCOPES.length; i++) {
      const entry = SPECIAL_SCOPES[i];
      if (inCidr(ipInt, entry.baseInt, entry.prefix)) {
        return entry.label;
      }
    }
    return "Pública";
  }

  function calculateSubnet(octets, prefix) {
    const ipInt = octetsToInt(octets);
    const maskInt = prefixToMask(prefix);
    const wildcardInt = (~maskInt) >>> 0;
    const networkInt = (ipInt & maskInt) >>> 0;
    const broadcastInt = (networkInt | wildcardInt) >>> 0;
    const total = Math.pow(2, 32 - prefix);

    let usable = 0;
    let firstHostInt = networkInt;
    let lastHostInt = broadcastInt;
    let note = "";

    if (prefix === 32) {
      usable = 1;
      firstHostInt = networkInt;
      lastHostInt = networkInt;
      note = "Prefixo /32 identifica um único endereço de host (sem endereço de broadcast distinto).";
    } else if (prefix === 31) {
      usable = 2;
      firstHostInt = networkInt;
      lastHostInt = broadcastInt;
      note = "Prefixo /31 conforme RFC 3021: os dois endereços são utilizáveis em enlaces ponto a ponto.";
    } else {
      usable = total - 2;
      firstHostInt = (networkInt + 1) >>> 0;
      lastHostInt = (broadcastInt - 1) >>> 0;
      if (prefix === 0) {
        note = "Prefixo /0 representa todo o espaço de endereçamento IPv4 (rota padrão).";
      }
    }

    const netScope = getScope(networkInt);
    const bcastScope = getScope(broadcastInt);
    const scopeLabel = netScope === bcastScope
      ? netScope
      : "Mista (abrange de \"" + netScope + "\" até \"" + bcastScope + "\")";

    const ipClass = getIpClass(ipInt);
    const netClass = getIpClass(networkInt);
    const classLabel = ipClass === netClass ? ipClass : netClass + " a " + getIpClass(broadcastInt);

    return {
      inputIp: intToIp(ipInt),
      ipInt: ipInt,
      prefix: prefix,
      cidr: intToIp(networkInt) + "/" + prefix,
      maskInt: maskInt,
      mask: intToIp(maskInt),
      wildcardInt: wildcardInt,
      wildcard: intToIp(wildcardInt),
      networkInt: networkInt,
      network: intToIp(networkInt),
      broadcastInt: broadcastInt,
      broadcast: intToIp(broadcastInt),
      firstHost: intToIp(firstHostInt),
      lastHost: intToIp(lastHostInt),
      total: total,
      usable: usable,
      classLabel: classLabel,
      scopeLabel: scopeLabel,
      note: note
    };
  }

  function buildSummaryText(res) {
    const lines = [
      "Resumo IPv4 / CIDR",
      "------------------",
      "Entrada informada : " + res.inputIp + "/" + res.prefix,
      "Endereço de rede  : " + res.network + "/" + res.prefix,
      "Broadcast         : " + res.broadcast,
      "Máscara decimal   : " + res.mask,
      "Máscara curinga   : " + res.wildcard,
      "Primeiro host útil: " + res.firstHost,
      "Último host útil  : " + res.lastHost,
      "Total de endereços: " + formatIntPt(res.total),
      "Hosts utilizáveis : " + formatIntPt(res.usable),
      "Classe / Escopo   : " + res.classLabel + " — " + res.scopeLabel
    ];
    if (res.note) {
      lines.push("Observação        : " + res.note);
    }
    return lines.join("\n");
  }

  // ---- Renderização da calculadora ----
  const calcForm = document.getElementById("calc-form");
  const ipInput = document.getElementById("ip-input");
  const prefixSelect = document.getElementById("prefix-select");
  const calcError = document.getElementById("calc-error");
  const calcResults = document.getElementById("calc-results");
  const resultCidrHeading = document.getElementById("result-cidr-heading");
  const kpiGrid = document.getElementById("kpi-grid");
  const summaryGrid = document.getElementById("summary-grid");
  const rfcNote = document.getElementById("rfc-note");
  const binaryView = document.getElementById("binary-view");
  const splitPrefixSelect = document.getElementById("split-prefix-select");
  const subnetMeta = document.getElementById("subnet-meta");
  const subnetCountBadge = document.getElementById("subnet-count-badge");
  const subnetCapNote = document.getElementById("subnet-cap-note");
  const subnetTableWrap = document.getElementById("subnet-table-wrap");
  const subnetTbody = document.getElementById("subnet-tbody");
  const copySummaryBtn = document.getElementById("copy-summary-btn");
  const copySummaryStatus = document.getElementById("copy-summary-status");

  let currentResult = null;
  let statusTimerSummary = null;

  function initPrefixSelect() {
    for (let p = 0; p <= 32; p++) {
      const opt = createEl("option", "", "/" + p);
      opt.value = String(p);
      prefixSelect.appendChild(opt);
    }
    prefixSelect.value = "24";
  }

  function renderSummary(res) {
    resultCidrHeading.textContent = res.cidr + " (entrada: " + res.inputIp + ")";

    if (kpiGrid) {
      clearChildren(kpiGrid);
      const kpis = [
        { label: "Rede", value: res.network, sub: "Prefixo /" + res.prefix, primary: true },
        { label: "Broadcast", value: res.broadcast, sub: res.prefix === 32 ? "Host único" : "Limite do bloco", primary: false },
        { label: "Máscara", value: res.mask, sub: "Curinga " + res.wildcard, primary: false },
        { label: "Hosts utilizáveis", value: formatIntPt(res.usable), sub: "Total: " + formatIntPt(res.total), primary: true }
      ];

      kpis.forEach(function (kpi) {
        const tile = createEl("div", "kpi-tile" + (kpi.primary ? " is-primary" : ""));
        tile.appendChild(createEl("div", "kpi-label", kpi.label));
        tile.appendChild(createEl("div", "kpi-value", kpi.value));
        tile.appendChild(createEl("div", "kpi-sub mono", kpi.sub));
        kpiGrid.appendChild(tile);
      });
    }

    clearChildren(summaryGrid);

    const items = [
      { label: "Primeiro host útil", value: res.firstHost, mono: true },
      { label: "Último host útil", value: res.lastHost, mono: true },
      { label: "Máscara curinga (wildcard)", value: res.wildcard, mono: true },
      { label: "Total de endereços", value: formatIntPt(res.total), mono: true },
      { label: "Bits de rede / host", value: res.prefix + " / " + (32 - res.prefix) + " bits", mono: true },
      { label: "Entrada informada", value: res.inputIp + "/" + res.prefix, mono: true },
      { label: "Classe / Escopo", value: res.classLabel + " — " + res.scopeLabel, mono: false, full: true }
    ];

    items.forEach(function (item) {
      const box = createEl("div", "kv-item" + (item.full ? " kv-full" : ""));
      const dt = createEl("dt", "", item.label);
      const dd = createEl("dd", item.mono ? "mono" : "", item.value);
      box.appendChild(dt);
      box.appendChild(dd);
      summaryGrid.appendChild(box);
    });

    if (res.note) {
      rfcNote.textContent = res.note;
      rfcNote.hidden = false;
    } else {
      rfcNote.textContent = "";
      rfcNote.hidden = true;
    }
  }

  function renderBinary(res) {
    clearChildren(binaryView);

    const headRow = createEl("div", "bin-row bin-head");
    headRow.appendChild(createEl("div", "bin-label", "Campo"));
    const headBits = createEl("div", "bin-bits");
    const headTrack = createEl("div", "octet-track");
    const octetRanges = ["1–8", "9–16", "17–24", "25–32"];
    for (let oct = 0; oct < 4; oct++) {
      if (oct > 0) {
        headTrack.appendChild(createEl("span", "octet-sep"));
      }
      const cell = createEl("div", "octet-head-cell");
      cell.appendChild(createEl("span", "", "Octeto " + (oct + 1)));
      cell.appendChild(createEl("span", "", octetRanges[oct]));
      headTrack.appendChild(cell);
    }
    headBits.appendChild(headTrack);
    headRow.appendChild(headBits);
    headRow.appendChild(createEl("div", "bin-dec", "Decimal"));
    binaryView.appendChild(headRow);

    const rows = [
      { label: "IP informado", value: res.ipInt, dec: res.inputIp },
      { label: "Máscara", value: res.maskInt, dec: res.mask },
      { label: "Rede", value: res.networkInt, dec: res.network },
      { label: "Broadcast", value: res.broadcastInt, dec: res.broadcast }
    ];

    rows.forEach(function (row) {
      const rowEl = createEl("div", "bin-row");
      rowEl.appendChild(createEl("div", "bin-label", row.label));

      const bitsCell = createEl("div", "bin-bits");
      const track = createEl("div", "octet-track");
      const binStr = intToBinary32(row.value);

      for (let oct = 0; oct < 4; oct++) {
        if (oct > 0) {
          track.appendChild(createEl("span", "octet-sep"));
        }
        const octetBox = createEl("span", "bit-octet");
        for (let b = 0; b < 8; b++) {
          const i = oct * 8 + b;
          const isNet = i < res.prefix;
          let bitClass = isNet ? "bit bit-net" : "bit bit-host";
          if (res.prefix > 0 && res.prefix < 32 && i === res.prefix - 1 && b !== 7) {
            bitClass += " bit-boundary";
          }
          octetBox.appendChild(createEl("span", bitClass, binStr[i]));
        }
        track.appendChild(octetBox);
      }

      bitsCell.appendChild(track);
      rowEl.appendChild(bitsCell);
      rowEl.appendChild(createEl("div", "bin-dec", row.dec));
      binaryView.appendChild(rowEl);
    });
  }

  function populateSplitOptions(currentPrefix, preferredPrefix) {
    clearChildren(splitPrefixSelect);
    if (currentPrefix >= 32) {
      const opt = createEl("option", "", "N/A (/32)");
      opt.value = "";
      splitPrefixSelect.appendChild(opt);
      splitPrefixSelect.disabled = true;
      subnetMeta.textContent = "Um bloco /32 possui apenas 1 endereço e não pode ser subdividido.";
      if (subnetCountBadge) {
        subnetCountBadge.hidden = true;
        subnetCountBadge.textContent = "";
      }
      subnetCapNote.hidden = true;
      subnetTableWrap.hidden = true;
      clearChildren(subnetTbody);
      return;
    }

    splitPrefixSelect.disabled = false;
    subnetTableWrap.hidden = false;

    for (let np = currentPrefix + 1; np <= 32; np++) {
      const count = Math.pow(2, np - currentPrefix);
      const opt = createEl("option", "", "/" + np + " (" + formatIntPt(count) + ")");
      opt.value = String(np);
      splitPrefixSelect.appendChild(opt);
    }

    let selected = preferredPrefix;
    if (!selected || selected <= currentPrefix || selected > 32) {
      selected = Math.min(currentPrefix + 2, 32);
    }
    splitPrefixSelect.value = String(selected);
    renderSubnetsTable(currentResult, selected);
  }

  function renderSubnetsTable(res, newPrefix) {
    clearChildren(subnetTbody);
    if (!res || newPrefix <= res.prefix || newPrefix > 32) {
      return;
    }

    const totalSubnets = Math.pow(2, newPrefix - res.prefix);
    const blockSize = Math.pow(2, 32 - newPrefix);
    const usablePerSubnet = newPrefix === 32 ? 1 : (newPrefix === 31 ? 2 : blockSize - 2);
    const displayCount = Math.min(totalSubnets, MAX_SUBNET_ROWS);

    if (subnetCountBadge) {
      subnetCountBadge.textContent =
        formatIntPt(displayCount) + " / " + formatIntPt(totalSubnets) + " exibidas";
      subnetCountBadge.hidden = false;
    }

    subnetMeta.textContent =
      res.cidr + " dividido em /" + newPrefix + ": " +
      formatIntPt(totalSubnets) + (totalSubnets === 1 ? " sub-rede" : " sub-redes") +
      " de " + formatIntPt(blockSize) + (blockSize === 1 ? " endereço" : " endereços") +
      " (" + formatIntPt(usablePerSubnet) + (usablePerSubnet === 1 ? " útil" : " úteis") + ").";

    if (totalSubnets > MAX_SUBNET_ROWS) {
      subnetCapNote.textContent =
        "Exibindo as primeiras " + MAX_SUBNET_ROWS + " de " + formatIntPt(totalSubnets) +
        " sub-redes geradas para manter a navegação leve.";
      subnetCapNote.hidden = false;
    } else {
      subnetCapNote.textContent = "";
      subnetCapNote.hidden = true;
    }

    const fragment = document.createDocumentFragment();
    for (let i = 0; i < displayCount; i++) {
      const subNetInt = (res.networkInt + i * blockSize) >>> 0;
      const subBcastInt = (subNetInt + blockSize - 1) >>> 0;

      let firstHost = subNetInt;
      let lastHost = subBcastInt;
      if (newPrefix < 31) {
        firstHost = (subNetInt + 1) >>> 0;
        lastHost = (subBcastInt - 1) >>> 0;
      }

      const tr = document.createElement("tr");
      tr.appendChild(createEl("td", "mono idx-col", String(i + 1)));
      tr.appendChild(createEl("td", "mono cidr-cell", intToIp(subNetInt) + "/" + newPrefix));
      tr.appendChild(createEl("td", "mono", intToIp(firstHost)));
      tr.appendChild(createEl("td", "mono", intToIp(lastHost)));
      tr.appendChild(createEl("td", "mono", intToIp(subBcastInt)));
      tr.appendChild(createEl("td", "mono num-col", formatIntPt(usablePerSubnet)));
      fragment.appendChild(tr);
    }
    subnetTbody.appendChild(fragment);
  }

  function updateActiveExampleChip() {
    const raw = ipInput.value.trim();
    document.querySelectorAll(".link-chip[data-example]").forEach(function (btn) {
      const example = btn.getAttribute("data-example");
      btn.classList.toggle("is-active", raw === example || (currentResult && currentResult.cidr === example));
    });
  }

  function runCalculation(syncSelect) {
    const fallbackPrefix = Number(prefixSelect.value);
    const parsed = parseInput(ipInput.value, fallbackPrefix);
    if (parsed.error) {
      calcError.textContent = parsed.error;
      calcError.hidden = false;
      calcResults.hidden = true;
      currentResult = null;
      updateActiveExampleChip();
      return;
    }

    calcError.textContent = "";
    calcError.hidden = true;
    calcResults.hidden = false;

    if (syncSelect && parsed.hasInlinePrefix) {
      prefixSelect.value = String(parsed.prefix);
    }

    const prevSplit = Number(splitPrefixSelect.value);
    currentResult = calculateSubnet(parsed.octets, parsed.prefix);
    renderSummary(currentResult);
    renderBinary(currentResult);
    populateSplitOptions(currentResult.prefix, prevSplit);
    updateActiveExampleChip();
  }

  calcForm.addEventListener("submit", function (event) {
    event.preventDefault();
    runCalculation(true);
  });

  prefixSelect.addEventListener("change", function () {
    const newPrefix = prefixSelect.value;
    const raw = ipInput.value.trim();
    if (raw.indexOf("/") !== -1) {
      const ipOnly = raw.split("/")[0].trim();
      ipInput.value = ipOnly + "/" + newPrefix;
    }
    runCalculation(false);
  });

  splitPrefixSelect.addEventListener("change", function () {
    const np = Number(splitPrefixSelect.value);
    if (currentResult && np > currentResult.prefix && np <= 32) {
      renderSubnetsTable(currentResult, np);
    }
  });

  document.querySelectorAll(".link-chip[data-example]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      ipInput.value = btn.getAttribute("data-example");
      runCalculation(true);
    });
  });

  copySummaryBtn.addEventListener("click", function () {
    if (!currentResult) {
      return;
    }
    clearTimeout(statusTimerSummary);
    copyText(buildSummaryText(currentResult))
      .then(function () {
        copySummaryStatus.textContent = "Resumo copiado";
        copySummaryStatus.classList.remove("is-error");
      })
      .catch(function () {
        copySummaryStatus.textContent = "Não foi possível copiar";
        copySummaryStatus.classList.add("is-error");
      });
    statusTimerSummary = setTimeout(function () {
      copySummaryStatus.textContent = "";
    }, 3000);
  });

  // ---- Checklist de Manutenção ----
  const metaTitleInput = document.getElementById("meta-title");
  const metaHostInput = document.getElementById("meta-host");
  const metaDateInput = document.getElementById("meta-date");
  const metaWindowInput = document.getElementById("meta-window");
  const metaOwnerInput = document.getElementById("meta-owner");
  const metaNotesInput = document.getElementById("meta-notes");
  const progressBlock = document.getElementById("progress-block");
  const progressText = document.getElementById("progress-text");
  const progressFill = document.getElementById("progress-fill");
  const checklistGroups = document.getElementById("checklist-groups");
  const addItemForm = document.getElementById("add-item-form");
  const newItemTextInput = document.getElementById("new-item-text");
  const newItemPhaseSelect = document.getElementById("new-item-phase");
  const copyMdBtn = document.getElementById("copy-md-btn");
  const downloadMdBtn = document.getElementById("download-md-btn");
  const printBtn = document.getElementById("print-btn");
  const checklistStatus = document.getElementById("checklist-status");
  const resetBtn = document.getElementById("reset-checklist-btn");
  const resetConfirmGroup = document.getElementById("reset-confirm-group");
  const resetConfirmBtn = document.getElementById("reset-confirm-btn");
  const resetCancelBtn = document.getElementById("reset-cancel-btn");

  let statusTimerChecklist = null;

  function todayIso() {
    const now = new Date();
    const y = String(now.getFullYear());
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + d;
  }

  function createDefaultState() {
    return {
      title: "",
      host: "",
      date: todayIso(),
      window: "",
      owner: "",
      notes: "",
      items: DEFAULT_ITEMS.map(function (item) {
        return {
          id: item.id,
          phase: item.phase,
          text: item.text,
          done: item.done
        };
      })
    };
  }

  function loadChecklistState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_CHECKLIST);
      if (!raw) {
        return createDefaultState();
      }
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.items)) {
        return createDefaultState();
      }
      const validItems = parsed.items
        .filter(function (item) {
          return item && typeof item.text === "string" && PHASE_LABELS[item.phase];
        })
        .map(function (item, idx) {
          return {
            id: typeof item.id === "string" ? item.id : "item-" + idx,
            phase: item.phase,
            text: item.text,
            done: Boolean(item.done)
          };
        });
      return {
        title: typeof parsed.title === "string" ? parsed.title : "",
        host: typeof parsed.host === "string" ? parsed.host : "",
        date: typeof parsed.date === "string" ? parsed.date : todayIso(),
        window: typeof parsed.window === "string" ? parsed.window : "",
        owner: typeof parsed.owner === "string" ? parsed.owner : "",
        notes: typeof parsed.notes === "string" ? parsed.notes : "",
        items: validItems
      };
    } catch (_) {
      return createDefaultState();
    }
  }

  let checklistState = loadChecklistState();

  function saveChecklistState() {
    try {
      localStorage.setItem(STORAGE_KEY_CHECKLIST, JSON.stringify(checklistState));
    } catch (_) {
      // Ignora indisponibilidade de localStorage.
    }
  }

  function showChecklistStatus(message, isError) {
    clearTimeout(statusTimerChecklist);
    checklistStatus.textContent = message;
    checklistStatus.classList.toggle("is-error", Boolean(isError));
    statusTimerChecklist = setTimeout(function () {
      checklistStatus.textContent = "";
    }, 3000);
  }

  function syncMetaInputs() {
    metaTitleInput.value = checklistState.title;
    metaHostInput.value = checklistState.host;
    metaDateInput.value = checklistState.date;
    metaWindowInput.value = checklistState.window;
    metaOwnerInput.value = checklistState.owner;
    metaNotesInput.value = checklistState.notes;
  }

  function updateProgress() {
    const total = checklistState.items.length;
    let done = 0;
    for (let i = 0; i < total; i++) {
      if (checklistState.items[i].done) {
        done++;
      }
    }
    const pct = total === 0 ? 0 : Math.round((done / total) * 100);
    progressText.textContent = done + " / " + total + " (" + pct + "%)";
    progressFill.style.width = pct + "%";
    if (progressBlock) {
      progressBlock.classList.toggle("is-complete", total > 0 && done === total);
    }
  }

  function renderChecklist() {
    clearChildren(checklistGroups);

    PHASE_ORDER.forEach(function (phaseKey) {
      const items = checklistState.items.filter(function (item) {
        return item.phase === phaseKey;
      });
      const doneInPhase = items.filter(function (item) {
        return item.done;
      }).length;

      const groupEl = createEl("div", "phase-group");
      groupEl.setAttribute("data-phase", phaseKey);
      const headerEl = createEl("div", "phase-header");
      headerEl.appendChild(createEl("h3", "phase-title", PHASE_LABELS[phaseKey]));
      headerEl.appendChild(createEl("span", "phase-count mono", doneInPhase + "/" + items.length));
      groupEl.appendChild(headerEl);

      if (items.length === 0) {
        groupEl.appendChild(createEl("p", "check-empty", "Nenhum item nesta etapa."));
      } else {
        const listEl = createEl("ul", "check-list");
        items.forEach(function (item) {
          const li = createEl("li", "check-item" + (item.done ? " is-done" : ""));
          const label = createEl("label", "check-label");

          const checkbox = document.createElement("input");
          checkbox.type = "checkbox";
          checkbox.className = "check-input";
          checkbox.checked = item.done;
          checkbox.addEventListener("change", function () {
            item.done = checkbox.checked;
            saveChecklistState();
            renderChecklist();
          });

          const textSpan = createEl("span", "check-text", item.text);
          label.appendChild(checkbox);
          label.appendChild(textSpan);

          const removeBtn = createEl("button", "btn-link-remove no-print", "Remover");
          removeBtn.type = "button";
          removeBtn.setAttribute("aria-label", "Remover item: " + item.text);
          removeBtn.addEventListener("click", function () {
            checklistState.items = checklistState.items.filter(function (entry) {
              return entry.id !== item.id;
            });
            saveChecklistState();
            renderChecklist();
          });

          li.appendChild(label);
          li.appendChild(removeBtn);
          listEl.appendChild(li);
        });
        groupEl.appendChild(listEl);
      }

      checklistGroups.appendChild(groupEl);
    });

    updateProgress();
  }

  function buildMarkdownReport() {
    const total = checklistState.items.length;
    const done = checklistState.items.filter(function (item) {
      return item.done;
    }).length;
    const pct = total === 0 ? 0 : Math.round((done / total) * 100);

    const lines = [
      "# Checklist de Manutenção",
      "",
      "- **Atividade:** " + (checklistState.title.trim() || "Não informado"),
      "- **Host / Equipamento:** " + (checklistState.host.trim() || "Não informado"),
      "- **Data:** " + (checklistState.date.trim() || "Não informado"),
      "- **Janela / Horário:** " + (checklistState.window.trim() || "Não informado"),
      "- **Responsável:** " + (checklistState.owner.trim() || "Não informado"),
      "- **Progresso:** " + done + "/" + total + " (" + pct + "%)",
      ""
    ];

    PHASE_ORDER.forEach(function (phaseKey) {
      lines.push("## " + PHASE_LABELS[phaseKey]);
      lines.push("");
      const items = checklistState.items.filter(function (item) {
        return item.phase === phaseKey;
      });
      if (items.length === 0) {
        lines.push("_Nenhum item nesta etapa._");
      } else {
        items.forEach(function (item) {
          lines.push("- [" + (item.done ? "x" : " ") + "] " + item.text);
        });
      }
      lines.push("");
    });

    if (checklistState.notes.trim()) {
      lines.push("## Observações, evidências e rollback");
      lines.push("");
      lines.push(checklistState.notes.trim());
      lines.push("");
    }

    return lines.join("\n");
  }

  function bindMetaInput(inputEl, key) {
    inputEl.addEventListener("input", function () {
      checklistState[key] = inputEl.value;
      saveChecklistState();
    });
  }

  bindMetaInput(metaTitleInput, "title");
  bindMetaInput(metaHostInput, "host");
  bindMetaInput(metaDateInput, "date");
  bindMetaInput(metaWindowInput, "window");
  bindMetaInput(metaOwnerInput, "owner");
  bindMetaInput(metaNotesInput, "notes");

  addItemForm.addEventListener("submit", function (event) {
    event.preventDefault();
    const text = newItemTextInput.value.trim();
    if (!text) {
      showChecklistStatus("Digite a descrição do item", true);
      newItemTextInput.focus();
      return;
    }
    checklistState.items.push({
      id: "c-" + Date.now() + "-" + Math.floor(Math.random() * 10000),
      phase: newItemPhaseSelect.value,
      text: text,
      done: false
    });
    newItemTextInput.value = "";
    saveChecklistState();
    renderChecklist();
    showChecklistStatus("Item adicionado", false);
  });

  copyMdBtn.addEventListener("click", function () {
    copyText(buildMarkdownReport())
      .then(function () {
        showChecklistStatus("Markdown copiado", false);
      })
      .catch(function () {
        showChecklistStatus("Não foi possível copiar", true);
      });
  });

  downloadMdBtn.addEventListener("click", function () {
    const content = buildMarkdownReport();
    const dateSlug = /^\d{4}-\d{2}-\d{2}$/.test(checklistState.date) ? checklistState.date : todayIso();
    const filename = "checklist-manutencao-" + dateSlug + ".md";
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
    showChecklistStatus("Arquivo " + filename + " gerado", false);
  });

  printBtn.addEventListener("click", function () {
    window.print();
  });

  resetBtn.addEventListener("click", function () {
    resetBtn.hidden = true;
    resetConfirmGroup.hidden = false;
  });

  resetCancelBtn.addEventListener("click", function () {
    resetConfirmGroup.hidden = true;
    resetBtn.hidden = false;
  });

  resetConfirmBtn.addEventListener("click", function () {
    checklistState = createDefaultState();
    saveChecklistState();
    syncMetaInputs();
    renderChecklist();
    resetConfirmGroup.hidden = true;
    resetBtn.hidden = false;
    showChecklistStatus("Checklist restaurado", false);
  });

  // ---- Inicialização ----
  initTheme();
  initPrefixSelect();
  runCalculation(true);
  syncMetaInputs();
  renderChecklist();
})();
