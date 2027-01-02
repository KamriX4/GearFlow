// Instalowane wyłącznie w sesji z kontami demonstracyjnymi.
export function demoLoginControls(accounts: typeof import("./orders").demo) {
  if (window.top !== window || location.origin !== "http://localhost:3000") return;

  const key = "gearflow-demo-role";
  const observer = new MutationObserver(prepareLogin);

  function prepareLogin() {
    const form = document.querySelector('input[autocomplete="current-password"]')?.closest("form");
    const email = form?.querySelector<HTMLInputElement>('input[type="email"]');
    const password = form?.querySelector<HTMLInputElement>('input[type="password"]');
    // Nuxt odblokowuje przycisk dopiero po podłączeniu obsługi formularza.
    if (!form || !email || !password || !form.querySelector('button[type="submit"]:enabled')) return;
    observer.disconnect();
    if (form.previousElementSibling?.id === "demo-login") return;

    const group = document.createElement("div");
    group.id = "demo-login";
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", "Konto testowe");
    group.innerHTML = `
      <style>
        #demo-login { margin-bottom: 16px; font-size: 14px; font-weight: 600; }
        #demo-login div { display: flex; padding: 3px; margin-top: 6px; background: var(--ui-bg-muted); border-radius: 9px; }
        #demo-login button { flex: 1; padding: 6px; border-radius: 6px; }
        #demo-login button:hover { background: var(--ui-bg-accented); }
        #demo-login button[aria-pressed=true] { background: var(--ui-primary); color: white; }
      </style>
      Konto testowe
      <div>
        <button type="button" value="client">Klient</button>
        <button type="button" value="advisor">Doradca</button>
      </div>`;
    form.before(group);
    const buttons = group.querySelectorAll("button");
    const choose = (role: "client" | "advisor") => {
      sessionStorage.setItem(key, role);
      for (const button of buttons) button.setAttribute("aria-pressed", String(button.value === role));
      email.value = accounts[role];
      password.value = accounts.password;
      for (const input of [email, password]) input.dispatchEvent(new Event("input", { bubbles: true }));
    };
    for (const button of buttons) button.onclick = () => choose(button.value === "advisor" ? "advisor" : "client");
    choose(sessionStorage.getItem(key) === "advisor" ? "advisor" : "client");
  }

  function syncPage() {
    observer.disconnect();
    if (!["/logowanie", "/login"].includes(location.pathname)) return;
    observer.observe(document, { subtree: true, childList: true, attributeFilter: ["disabled"] });
    prepareLogin();
  }
  window.navigation.addEventListener("currententrychange", syncPage);
  syncPage();
}

// Playwright instaluje ten skrypt tylko w nagrywarce i testach symulacji.
export function simulationControls(stages: Record<string, { label: string }>) {
  if (window.top !== window || location.origin !== "http://localhost:3000")
    return;
  document.addEventListener("DOMContentLoaded", () => {
    const root = document.createElement("div").attachShadow({ mode: "open" });
    root.innerHTML = `
      <style>
        :host { font: 14px/1.5 system-ui, sans-serif; color-scheme: light; }
        * { box-sizing: border-box; }
        button, textarea, select { font: inherit; border-radius: 8px; padding: 9px 12px; }
        button { cursor: pointer; border: 0; background: #192233; color: white; font-weight: 600; }
        button:hover { filter: brightness(1.2); }
        #open { position: fixed; bottom: 12px; right: 12px; z-index: 9999; box-shadow: 0 2px 8px #0003; }
        #open::before { content: ''; display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: #ff711e; margin-right: 7px; }
        dialog { width: min(440px, 94vw); max-height: 90dvh; padding: 22px; background: white; color: #192233; border: none; border-radius: 16px; }
        dialog::backdrop { background: #10182880; }
        header, footer { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
        header { font-size: 18px; }
        #close { padding: 4px 8px; background: #eef1f6; color: #192233; }
        p { color: #525d70; }
        label { display: block; font-weight: 600; }
        textarea, select { display: block; width: 100%; margin-top: 4px; background: white; color: #192233; border: 1px solid #bec6d1; font-weight: 400; }
        footer { margin-top: 16px; }
        #receive { width: 100%; margin-top: 16px; }
        button[value="Rejected"] { background: #fff1ed; color: #a42612; }
        [role=alert] { color: #a42612; }
      </style>
      <button id="open">Symulacja</button>
      <dialog aria-labelledby="heading">
        <header><strong id="heading">Decyzja warsztatu</strong><button id="close" aria-label="Zamknij">×</button></header>
        <p>Tryb Playwright. Dane znikną po zakończeniu sesji.</p>
        <form>
          <div id="decision">
            <label>Powód odrzucenia<textarea name="reason" maxlength="500" rows="3" placeholder="Wymagany przy odmowie"></textarea></label>
            <footer><button value="Rejected">Odrzuć</button><button value="Confirmed">Potwierdź wizytę</button></footer>
          </div>
          <button id="receive" value="Repair">Przyjmij pojazd</button>
          <div id="repair">
            <label>Etap naprawy<select name="stage"></select></label>
            <footer><button value="Repair">Zmień status naprawy</button></footer>
          </div>
        </form>
        <p role="alert"></p>
      </dialog>`;
    document.body.append(root.host);
    const dialog = root.querySelector("dialog")!;
    const error = root.querySelector("[role=alert]")!;
    const form = root.querySelector("form")!;
    const open = root.getElementById("open")!;
    function syncPage() {
      dialog.close();
      open.hidden = location.pathname !== "/status" || !location.hash;
    }
    syncPage();
    window.navigation.addEventListener("currententrychange", syncPage);
    root.getElementById("close")!.onclick = () => dialog.close();
    const select = root.querySelector("select")!;
    function simulate(data: object) {
      return fetch("/api/simulation/decision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, token: location.hash.slice(1) }),
      });
    }
    open.onclick = async () => {
      form.reset();
      error.textContent = "";
      const response = await simulate({ status: "Read" });
      const { status, repair, message } = await response.json();
      if (!response.ok) error.textContent = message;
      root.getElementById("decision")!.hidden = !!repair || !response.ok;
      root.getElementById("receive")!.hidden = status !== "Confirmed" || !!repair;
      root.getElementById("repair")!.hidden = !repair;
      select.replaceChildren();
      if (repair) {
        for (const [value, { label }] of Object.entries(stages))
          select.add(new Option(label, value));
        select.value = repair.status;
      }
      dialog.showModal();
    };
    let sending = false;
    form.oninput = () => {
      error.textContent = "";
    };
    form.onsubmit = async (event) => {
      event.preventDefault();
      if (sending) return;
      const fields = Object.fromEntries(new FormData(form));
      const action = (event.submitter as HTMLButtonElement | null)?.value;
      if (event.submitter?.id === "receive") fields.stage = "Received";
      sending = true;
      try {
        const response = await simulate({ ...fields, status: action, now: new Date().toISOString() });
        if (!response.ok) {
          sending = false;
          error.textContent = (await response.json()).message;
          return;
        }
        location.reload();
      } catch {
        sending = false;
        error.textContent = "Nie udało się wykonać symulacji.";
      }
    };
  });
}
