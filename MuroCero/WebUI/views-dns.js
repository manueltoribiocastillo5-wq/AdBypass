/* MuroCero — integrated AdGuard DNS sheet (Network Extension, one confirmation). */

function renderDnsSheet() {
  const info = protectionInfo();
  const dns = info.dns;
  const managed = ui.native.dnsManaged === true;
  const busy = ui.dnsBusy === true;
  const cls = dns.on === true ? "is-on" : dns.on === false ? "is-off" : "is-unknown";
  const statusTitle = dns.on === true ? t("dns.statusOn") : dns.on === false ? t("dns.statusOff") : t("dns.statusChecking");
  const statusText = dns.on === true ? t("dns.statusOnText") : dns.on === false ? t("dns.statusOffText") : t("dns.statusCheckingText");
  const action = managed ? "disable-dns" : "enable-dns";
  const actionLabel = managed
    ? (busy ? t("dns.deactivating") : t("dns.deactivate"))
    : (busy ? t("dns.activating") : t("dns.activate"));
  const actionIcon = managed ? "x" : busy ? "refresh" : "shieldCheck";
  const downloadBusy = ui.dnsDownloadBusy === true;

  return `<div class="overlay" data-action="backdrop">
    <div class="sheet dns-sheet" role="dialog" aria-modal="true" aria-labelledby="dns-title">
      <header class="sheet-header">
        <div class="sheet-header-title"><span class="header-ic">${icon("dns", 18)}</span><h2 id="dns-title">${t("dns.title")}</h2></div>
        <button class="close-btn" type="button" data-action="close-sheet" aria-label="${t("dns.close")}">${icon("x", 18)}</button>
      </header>
      <div class="sheet-scroll dns-body">
        <p class="sheet-lead dns-lead">${t("dns.lead")}</p>

        <div class="dns-status-card ${cls}">
          <span class="dns-status-ic">${icon(dns.on === true ? "check" : "globe", 20)}</span>
          <div class="dns-status-copy"><strong>${statusTitle}</strong><p>${statusText}</p></div>
          <button class="btn btn-soft dns-check-btn ${ui.checkingDns ? "is-busy" : ""}" type="button" data-action="check-dns" ${ui.checkingDns ? "disabled" : ""}>
            ${icon("refresh", 15)}<span>${ui.checkingDns ? t("dns.checking") : t("dns.check")}</span>
          </button>
        </div>

        <section class="dns-install" aria-labelledby="dns-profile-title">
          <h3 id="dns-profile-title">${t("dns.profileTitle")}</h3>
          <p>${t("dns.profileLead")}</p>
          <button class="btn btn-primary btn-block ${downloadBusy ? "is-busy" : ""}" type="button" data-action="download-dns" ${downloadBusy ? "disabled" : ""}>
            ${icon("download", 18)}<span>${t("dns.downloadProfile")}</span>
          </button>
          <p class="inline-hint">${icon("info", 15)}<span>${t("dns.profileHint")}</span></p>
        </section>

        <section class="dns-install" aria-labelledby="dns-install-title">
          <h3 id="dns-install-title">${t("dns.activateTitle")}</h3>
          <p>${t("dns.activateLead")}</p>
          <button class="btn ${managed ? "btn-soft" : "btn-primary"} btn-block ${busy ? "is-busy" : ""}" type="button" data-action="${action}" ${busy ? "disabled" : ""}>
            ${icon(actionIcon, 18)}<span>${actionLabel}</span>
          </button>
          <p class="inline-hint">${icon("info", 15)}<span>${t("dns.activateHint")}</span></p>
        </section>

        <section class="dns-card" aria-labelledby="dns-server-title">
          <div class="dns-card-head">
            <span class="tile tile-teal">${icon("dns", 18)}</span>
            <div><h3 id="dns-server-title">${t("dns.serverTitle")}</h3><p>${t("dns.serverSub")}</p></div>
          </div>
          <dl class="dns-grid">
            <div><dt>${t("dns.ipv4")}</dt><dd><code>94.140.14.14</code><code>94.140.15.15</code></dd></div>
            <div><dt>${t("dns.doh")}</dt><dd><code>https://dns.adguard-dns.com/dns-query</code></dd></div>
            <div><dt>${t("dns.dot")}</dt><dd><code>tls://dns.adguard-dns.com</code></dd></div>
            <div><dt>${t("dns.host")}</dt><dd><code>dns.adguard-dns.com</code></dd></div>
          </dl>
        </section>

        <section class="dns-steps" aria-label="${t("dns.managedTitle")}">
          <div class="dns-platform-card">
            <h3>${icon("auto", 18)}<span>${t("dns.managedTitle")}</span></h3>
            <p>${t("dns.managedText")}</p>
          </div>
        </section>

        <p class="callout">${icon("info", 16)}<span>${t("dns.note")}</span></p>
      </div>
    </div>
  </div>`;
}

globalThis.renderDnsSheet = renderDnsSheet;
