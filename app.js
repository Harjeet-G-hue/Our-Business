(() => {
  "use strict";

  const STORAGE_KEY = "tony-guy-salon-manager-v1";
  const DEFAULT_STATE = { daily: [], staff: [], expenses: [], products: [], profile: null, settings: { desiredProfit: 50000, workingDays: 26 } };
  const COUNTRY_CALLING_CODES = `
    AF:93 AL:355 DZ:213 AS:1 AD:376 AO:244 AI:1 AQ:672 AG:1 AR:54 AM:374 AW:297 AU:61 AT:43 AZ:994
    BS:1 BH:973 BD:880 BB:1 BY:375 BE:32 BZ:501 BJ:229 BM:1 BT:975 BO:591 BQ:599 BA:387 BW:267 BR:55
    IO:246 VG:1 BN:673 BG:359 BF:226 BI:257 KH:855 CM:237 CA:1 CV:238 KY:1 CF:236 TD:235 CL:56 CN:86
    CX:61 CC:61 CO:57 KM:269 CG:242 CD:243 CK:682 CR:506 CI:225 HR:385 CU:53 CW:599 CY:357 CZ:420
    DK:45 DJ:253 DM:1 DO:1 EC:593 EG:20 SV:503 GQ:240 ER:291 EE:372 ET:251 FK:500 FO:298 FJ:679
    FI:358 AX:358 FR:33 GF:594 PF:689 TF:262 GA:241 GM:220 GE:995 DE:49 GH:233 GI:350 GR:30 GL:299
    GD:1 GP:590 GU:1 GT:502 GG:44 GN:224 GW:245 GY:592 HT:509 HM:672 VA:39 HN:504 HK:852 HU:36
    IS:354 IN:91 ID:62 IR:98 IQ:964 IE:353 IM:44 IL:972 IT:39 JM:1 JP:81 JE:44 JO:962 KZ:7 KE:254
    KI:686 XK:383 KP:850 KR:82 KW:965 KG:996 LA:856 LV:371 LB:961 LS:266 LR:231 LY:218 LI:423 LT:370
    LU:352 MO:853 MK:389 MG:261 MW:265 MY:60 MV:960 ML:223 MT:356 MH:692 MQ:596 MR:222 MU:230
    YT:262 MX:52 FM:691 MD:373 MC:377 MN:976 ME:382 MS:1 MA:212 MZ:258 MM:95 NA:264 NR:674 NP:977
    NL:31 NC:687 NZ:64 NI:505 NE:227 NG:234 NU:683 NF:672 MP:1 NO:47 OM:968 PK:92 PW:680 PS:970
    PA:507 PG:675 PY:595 PE:51 PH:63 PN:64 PL:48 PT:351 PR:1 QA:974 RE:262 RO:40 RU:7 RW:250
    SH:290 KN:1 LC:1 BL:590 MF:590 PM:508 VC:1 WS:685 SM:378 ST:239 SA:966 SN:221 RS:381 SC:248
    SL:232 SG:65 SX:1 SK:421 SI:386 SB:677 SO:252 ZA:27 GS:500 SS:211 ES:34 LK:94 SD:249 SR:597
    SJ:47 SZ:268 SE:46 CH:41 SY:963 TW:886 TJ:992 TZ:255 TH:66 TL:670 TG:228 TK:690 TO:676 TT:1
    TN:216 TR:90 TM:993 TC:1 TV:688 UG:256 UA:380 AE:971 GB:44 US:1 UM:1 UY:598 UZ:998 VU:678
    VE:58 VN:84 WF:681 EH:212 YE:967 ZM:260 ZW:263 AC:247
  `.trim().split(/\s+/).map((entry) => {
    const [region, dialCode] = entry.split(":");
    return { region, dialCode: `+${dialCode}` };
  });
  const REGION_NAMES = new Intl.DisplayNames(["en"], { type: "region" });
  const ACCOUNTS_STORAGE_KEY = "tony-guy-salon-accounts-v1";
  let migratedAccountCode = "";
  const legacyState = loadState();
  let accounts = loadAccounts(legacyState);
  let state = structuredClone(DEFAULT_STATE);
  let activeAccountCode = "";
  let activePage = "dashboard";
  let toastTimer;
  const $ = (id) => document.getElementById(id);
  const byId = (a, b) => String(b.date || b.joining || "").localeCompare(String(a.date || a.joining || ""));
  const monthNow = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  };
  const todayISO = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  };
  const fmt = (value) => `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  const num = (id) => Number($(id).value || 0);
  const inMonth = (date, month) => Boolean(date && date.slice(0, 7) === month);
  const sum = (items, getter) => items.reduce((total, item) => total + Number(getter(item) || 0), 0);
  const makeId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
  const safe = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
  const moneyClass = (value) => Number(value) < 0 ? "negative" : "positive";

  function normalizeProfile(profile) {
    if (!profile || typeof profile !== "object") return null;
    const businessName = String(profile.businessName || "").trim();
    const ownerName = String(profile.ownerName || "").trim();
    const phone = String(profile.phone || "").trim();
    const digitCount = phone.replace(/\D/g, "").length;
    if (!businessName || !ownerName || !/^[+0-9(). -]+$/.test(phone) || digitCount < 7 || digitCount > 15) return null;
    const countryRegion = COUNTRY_CALLING_CODES.some((country) => country.region === profile.countryRegion)
      ? profile.countryRegion
      : "";
    return { businessName, ownerName, phone, countryRegion };
  }

  function countryName(region) {
    const name = REGION_NAMES.of(region);
    return name && name !== region ? name : region;
  }

  function countryForPhone(phone) {
    const digits = String(phone || "").replace(/\D/g, "");
    const matches = COUNTRY_CALLING_CODES.filter((country) => digits.startsWith(country.dialCode.slice(1)));
    const longestCode = Math.max(0, ...matches.map((country) => country.dialCode.length));
    const preferredRegion = { "+1": "US", "+7": "RU", "+44": "GB" }[
      matches.find((country) => country.dialCode.length === longestCode)?.dialCode
    ];
    return matches.find((country) => country.dialCode.length === longestCode && country.region === preferredRegion) ||
      matches.find((country) => country.dialCode.length === longestCode) || null;
  }

  function populateCountryOptions() {
    const countries = COUNTRY_CALLING_CODES.slice().sort((a, b) => countryName(a.region).localeCompare(countryName(b.region)));
    $("profileCountryCode").innerHTML = `<option value="">Choose a country</option>${countries.map((country) =>
      `<option value="${country.region}">${safe(countryName(country.region))} (${country.dialCode})</option>`
    ).join("")}`;
  }

  function loadState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return structuredClone(DEFAULT_STATE);
      const parsed = JSON.parse(saved);
      if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.daily) || !Array.isArray(parsed.staff) ||
          !Array.isArray(parsed.expenses) || !Array.isArray(parsed.products) || !parsed.settings || typeof parsed.settings !== "object") {
        throw new Error("The saved salon data has an unexpected format.");
      }
      return {
        daily: parsed.daily,
        staff: parsed.staff,
        expenses: parsed.expenses,
        products: parsed.products,
        profile: normalizeProfile(parsed.profile),
        settings: {
          desiredProfit: Math.max(0, Number(parsed.settings.desiredProfit) || 0),
          workingDays: Math.min(31, Math.max(1, Number(parsed.settings.workingDays) || 26))
        }
      };
    } catch (error) {
      window.addEventListener("DOMContentLoaded", () => showToast(`Could not load saved data: ${error.message}`), { once: true });
      return structuredClone(DEFAULT_STATE);
    }
  }

  function generateAccountCode(businessName, phone) {
    const businessSlug = String(businessName).normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "salon";
    const phoneDigits = String(phone || "").replace(/\D/g, "");
    return `${businessSlug}-${phoneDigits.slice(-4)}`;
  }

  function generateRecoveryCode(businessName) {
    const businessSlug = generateAccountCode(businessName, "").replace(/-$/, "");
    let code;
    do {
      const randomValue = new Uint32Array(1);
      window.crypto.getRandomValues(randomValue);
      code = `${businessSlug}-${String(randomValue[0] % 1000000).padStart(6, "0")}`;
    } while (accounts[code]);
    return code;
  }

  function validAccountState(value) {
    return value && typeof value === "object" && Array.isArray(value.daily) && Array.isArray(value.staff) &&
      Array.isArray(value.expenses) && Array.isArray(value.products) && value.settings && typeof value.settings === "object" &&
      normalizeProfile(value.profile);
  }

  function saveAccounts() {
    localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify({ accounts }));
  }

  function loadAccounts(previousState) {
    try {
      const saved = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (!parsed || !parsed.accounts || typeof parsed.accounts !== "object" || Array.isArray(parsed.accounts)) {
          throw new Error("The saved account list has an unexpected format.");
        }
        const loaded = {};
        Object.entries(parsed.accounts).forEach(([code, account]) => {
          if (!validAccountState(account)) throw new Error(`Account ${code} has invalid saved data.`);
          loaded[code.toLowerCase()] = {
            daily: account.daily,
            staff: account.staff,
            expenses: account.expenses,
            products: account.products,
            profile: normalizeProfile(account.profile),
            settings: {
              desiredProfit: Math.max(0, Number(account.settings.desiredProfit) || 0),
              workingDays: Math.min(31, Math.max(1, Number(account.settings.workingDays) || 26))
            }
          };
        });
        return loaded;
      }
    } catch (error) {
      window.addEventListener("DOMContentLoaded", () => showToast(`Could not load saved accounts: ${error.message}`), { once: true });
      return {};
    }

    const profile = normalizeProfile(previousState.profile);
    if (!profile) return {};
    const code = generateAccountCode(profile.businessName, profile.phone);
    migratedAccountCode = code;
    const migrated = { ...previousState, profile };
    const loaded = { [code]: migrated };
    try {
      localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify({ accounts: loaded }));
    } catch (error) {
      window.addEventListener("DOMContentLoaded", () => showToast(`Could not migrate your saved account: ${error.message}`), { once: true });
    }
    return loaded;
  }

  function persist(change) {
    const previous = JSON.stringify(state);
    const previousAccounts = JSON.stringify(accounts);
    try {
      change();
      if (!activeAccountCode) throw new Error("Log in before saving salon records.");
      accounts[activeAccountCode] = state;
      saveAccounts();
      renderAll();
      return true;
    } catch (error) {
      state = JSON.parse(previous);
      accounts = JSON.parse(previousAccounts);
      showToast(`Could not save your changes: ${error.message}`);
      return false;
    }
  }

  function showToast(message) {
    const toast = $("toast");
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 3200);
  }

  function displayDate(date, options = { day: "numeric", month: "short", year: "numeric" }) {
    if (!date) return "—";
    const [year, month, day] = date.split("-").map(Number);
    return new Date(year, month - 1, day).toLocaleDateString("en-IN", options);
  }

  function currentMonth() {
    return $("dashboardMonth").value || monthNow();
  }

  function monthRecords(month) {
    const daily = state.daily.filter((item) => inMonth(item.date, month));
    const expenses = state.expenses.filter((item) => inMonth(item.date, month));
    const products = state.products.filter((item) => inMonth(item.date, month));
    const monthEnd = `${month}-31`;
    const staff = state.staff.filter((item) => !item.joining || item.joining <= monthEnd);
    const revenue = sum(daily, (item) => Number(item.cash) + Number(item.digital));
    const dailyCosts = sum(daily, (item) => Number(item.expense) + Number(item.misc));
    const operating = sum(expenses, (item) => item.amount);
    const productCost = sum(products, (item) => item.price);
    const payroll = sum(staff, (item) => Number(item.salary) + Number(item.bonus));
    const totalExpenses = dailyCosts + operating + productCost + payroll;
    return { daily, expenses, products, staff, revenue, dailyCosts, operating, productCost, payroll, totalExpenses, net: revenue - totalExpenses };
  }

  function dailyTotal(item) {
    return Number(item.cash || 0) + Number(item.digital || 0);
  }

  function dailyCostsFor(item) {
    return Number(item.expense || 0) + Number(item.misc || 0);
  }

  function expenseOnDate(date) {
    const daily = sum(state.daily.filter((item) => item.date === date), dailyCostsFor);
    const operating = sum(state.expenses.filter((item) => item.date === date), (item) => item.amount);
    const products = sum(state.products.filter((item) => item.date === date), (item) => item.price);
    return daily + operating + products;
  }

  function targetValues(month) {
    const stats = monthRecords(month);
    const year = Number(month.slice(0, 4));
    const monthIndex = Number(month.slice(5, 7)) - 1;
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const workingDays = Math.min(daysInMonth, Math.max(1, Number(state.settings.workingDays) || 1));
    const requiredRevenue = stats.totalExpenses + Number(state.settings.desiredProfit || 0);
    const daily = requiredRevenue / workingDays;
    const remaining = Math.max(0, requiredRevenue - stats.revenue);
    const progress = requiredRevenue > 0 ? Math.min(100, (stats.revenue / requiredRevenue) * 100) : (stats.revenue > 0 ? 100 : 0);
    return { stats, workingDays, daysInMonth, requiredRevenue, daily, weekly: requiredRevenue * 7 / daysInMonth, remaining, progress, ahead: stats.revenue >= requiredRevenue };
  }

  function renderAll() {
    renderBusinessProfile();
    renderDashboard();
    renderDaily();
    renderStaff();
    renderExpenses();
    renderProducts();
    renderReports();
  }

  function ownerInitials(name) {
    return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  }

  function businessInitials(name) {
    return name.replace(/&/g, " ").trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  }

  function renderBusinessProfile() {
    if (!state.profile) return;
    const { businessName, ownerName, phone } = state.profile;
    const initials = businessInitials(businessName) || "S";
    $("brandMark").textContent = initials;
    $("setupBrandMark").textContent = initials;
    $("businessName").textContent = businessName;
    $("salonChipName").textContent = businessName.toUpperCase();
    $("breadcrumbBusinessName").textContent = businessName.toUpperCase();
    $("brandLink").setAttribute("aria-label", `${businessName} dashboard`);
    $("footerBusinessName").textContent = businessName.toUpperCase();
    $("sidebarOwnerName").textContent = ownerName;
    $("sidebarOwnerPhone").textContent = phone;
    $("ownerInitials").textContent = ownerInitials(ownerName) || "OW";
    $("headerOwnerInitials").textContent = ownerInitials(ownerName) || "OW";
    $("headerOwnerName").textContent = ownerName;
    $("setupBusinessPreview").textContent = businessName;
    document.title = businessName;
  }

  function openProfileEditor() {
    $("setupEyebrow").textContent = "BUSINESS PROFILE";
    $("setupTitle").innerHTML = "Update your <em>business details.</em>";
    $("setupIntro").textContent = "Keep your salon and contact details up to date.";
    $("authTabs").hidden = true;
    $("loginForm").hidden = true;
    $("registrationSuccess").hidden = true;
    $("businessProfileForm").hidden = false;
    $("profileSubmit").innerHTML = "Save business details <span>→</span>";
    $("profileCancel").hidden = false;
    $("profileError").textContent = "";
    $("profileBusinessName").value = state.profile ? state.profile.businessName : "";
    $("profileOwnerName").value = state.profile ? state.profile.ownerName : "";
    const profileCountry = state.profile && (
      COUNTRY_CALLING_CODES.find((country) => country.region === state.profile.countryRegion) || countryForPhone(state.profile.phone)
    );
    $("profileCountryCode").value = profileCountry ? profileCountry.region : "";
    const phoneDigits = state.profile ? state.profile.phone.replace(/\D/g, "") : "";
    $("profilePhone").value = profileCountry ? phoneDigits.slice(profileCountry.dialCode.length - 1) : phoneDigits;
    $("appShell").inert = true;
    document.body.classList.add("setup-open");
    $("businessSetup").hidden = false;
    $("profileBusinessName").focus();
  }

  function showAuthMode(mode) {
    const login = mode === "login";
    $("authTabs").hidden = false;
    $("registrationSuccess").hidden = true;
    $("recoveryForm").hidden = true;
    $("recoverySuccess").hidden = true;
    $("businessProfileForm").hidden = login;
    $("loginForm").hidden = !login;
    $("profileCancel").hidden = true;
    $("setupEyebrow").textContent = login ? "WELCOME BACK" : "CREATE YOUR SALON ACCOUNT";
    $("setupTitle").innerHTML = login ? "Log in to <em>your salon.</em>" : "Register <em>your salon.</em>";
    $("setupIntro").textContent = login
      ? "Enter the account code you received when you registered."
      : "Add your business and contact details to get started.";
    $("setupPrivacyNote").textContent = "Your account and salon records are stored in this browser. Your code is an account ID, not a secure password.";
    document.querySelectorAll("[data-auth-mode]").forEach((button) => {
      button.classList.toggle("active", button.dataset.authMode === mode);
    });
    $("profileError").textContent = "";
    $("loginError").textContent = "";
    $("setupBrandMark").textContent = "OB";
    $("setupBusinessPreview").textContent = "Our Business";
    $("appShell").inert = true;
    document.body.classList.add("setup-open");
    $("businessSetup").hidden = false;
    document.title = "Our Business";
    (login ? $("loginCode") : $("profileBusinessName")).focus();
  }

  function showCodeRecovery() {
    $("loginForm").hidden = true;
    $("recoverySuccess").hidden = true;
    $("recoveryError").textContent = "";
    $("recoveryForm").hidden = false;
    $("setupEyebrow").textContent = "ACCOUNT RECOVERY";
    $("setupTitle").innerHTML = "Get a new <em>account code.</em>";
    $("setupIntro").textContent = "Enter the phone number saved with your salon account.";
    $("recoveryPhone").focus();
  }

  function showRegistrationSuccess(code, migrated) {
    $("authTabs").hidden = true;
    $("businessProfileForm").hidden = true;
    $("loginForm").hidden = true;
    $("registrationSuccess").hidden = false;
    $("setupEyebrow").textContent = migrated ? "ACCOUNT READY" : "REGISTRATION COMPLETE";
    $("setupTitle").innerHTML = migrated ? "Your account is <em>ready.</em>" : "Your salon is <em>registered.</em>";
    $("setupIntro").textContent = migrated
      ? "We kept your existing salon records and generated your account code."
      : "Save this code so you can log in to this salon again.";
    $("generatedCode").textContent = code;
    $("openDashboardButton").innerHTML = migrated ? "Open your dashboard <span>→</span>" : "Continue to dashboard <span>→</span>";
    $("setupPrivacyNote").textContent = "Your salon data remains in this browser. Download a backup before clearing browser storage.";
    $("appShell").inert = true;
    document.body.classList.add("setup-open");
    $("businessSetup").hidden = false;
  }

  function openDashboard(code) {
    const account = accounts[code];
    if (!account) {
      showAuthMode("login");
      $("loginError").textContent = "That account code was not found in this browser.";
      return;
    }
    activeAccountCode = code;
    state = JSON.parse(JSON.stringify(account));
    $("businessSetup").hidden = true;
    $("appShell").inert = false;
    document.body.classList.remove("setup-open");
    renderAll();
    $("dashboardMonth").focus();
  }

  function logOut() {
    activeAccountCode = "";
    state = structuredClone(DEFAULT_STATE);
    showAuthMode(Object.keys(accounts).length ? "login" : "register");
  }

  function closeProfileEditor() {
    if (!state.profile) return;
    $("businessSetup").hidden = true;
    $("appShell").inert = false;
    document.body.classList.remove("setup-open");
    renderAll();
    $("editProfileButton").focus();
  }

  function renderDashboard() {
    const month = currentMonth();
    const stats = monthRecords(month);
    const todayRows = state.daily.filter((item) => item.date === todayISO());
    const todayRevenue = sum(todayRows, dailyTotal);
    const todayCustomers = sum(todayRows, (item) => item.customers);
    const todayExpenses = expenseOnDate(todayISO());
    const target = targetValues(month);
    $("todayRevenue").textContent = fmt(todayRevenue);
    $("todayTransactions").textContent = `From ${todayCustomers} ${todayCustomers === 1 ? "customer" : "customers"}`;
    $("todayExpenses").textContent = fmt(todayExpenses);
    $("todayProfit").textContent = fmt(todayRevenue - todayExpenses);
    $("todayProfit").className = `metric-value ${moneyClass(todayRevenue - todayExpenses)}`;
    $("todayProfitCaption").textContent = todayRevenue - todayExpenses >= 0 ? "Revenue less expenses" : "Today's expenses exceed revenue";
    $("monthRevenue").textContent = fmt(stats.revenue);
    $("monthExpenses").textContent = fmt(stats.totalExpenses);
    $("monthProfit").textContent = fmt(stats.net);
    $("monthProfit").className = `metric-value ${moneyClass(stats.net)}`;
    $("monthProfitCaption").textContent = stats.net >= 0 ? "Revenue less expenses" : "Expenses exceed revenue";
    $("monthDailyAverage").textContent = `${fmt(stats.revenue / target.workingDays)} per working day`;
    $("goalValue").textContent = fmt(state.settings.desiredProfit);
    $("dailyTarget").textContent = fmt(target.daily);
    $("requiredMonthlyRevenue").textContent = fmt(target.requiredRevenue);
    $("targetProgressText").textContent = `${Math.round(target.progress)}%`;
    $("targetProgress").style.width = `${target.progress}%`;
    $("targetStatus").textContent = target.ahead && target.requiredRevenue > 0
      ? `You're ahead by ${fmt(stats.revenue - target.requiredRevenue)}.`
      : `You need ${fmt(target.remaining)} more revenue to reach your goal.`;
    $("recentEntries").innerHTML = state.daily.slice().sort(byId).slice(0, 5).map((item) => {
      const total = dailyTotal(item);
      const net = total - dailyCostsFor(item);
      return `<tr><td>${safe(displayDate(item.date))}</td><td>${safe(item.customers || 0)}</td><td>${fmt(total)}</td><td>${fmt(dailyCostsFor(item))}</td><td class="${moneyClass(net)}">${fmt(net)}</td><td>${rowActions("daily", item.id)}</td></tr>`;
    }).join("") || emptyRow(6, "No daily entries yet. Add your first entry to see your business here.");
    drawOverviewChart(month);
  }

  function renderDaily() {
    const month = currentMonth();
    $("dailyMonthRevenue").textContent = fmt(monthRecords(month).revenue);
    $("dailyCount").textContent = `${state.daily.length} ${state.daily.length === 1 ? "entry" : "entries"}`;
    $("dailyEntries").innerHTML = state.daily.slice().sort(byId).map((item) => {
      const revenue = dailyTotal(item);
      const expenses = dailyCostsFor(item);
      return `<tr><td>${safe(displayDate(item.date))}</td><td>${safe(item.customers || 0)}</td><td>${fmt(item.cash)}</td><td>${fmt(item.digital)}</td><td>${fmt(revenue)}</td><td>${fmt(expenses)}</td><td class="${moneyClass(revenue - expenses)}">${fmt(revenue - expenses)}</td><td>${rowActions("daily", item.id)}</td></tr>`;
    }).join("") || emptyRow(8, "No daily entries recorded yet.");
  }

  function renderStaff() {
    const staff = state.staff;
    const payroll = sum(staff, (item) => Number(item.salary) + Number(item.bonus));
    const paid = sum(staff.filter((item) => item.status === "Paid"), (item) => Number(item.salary) + Number(item.bonus));
    $("staffPayroll").textContent = fmt(payroll);
    $("staffPayrollHeading").textContent = fmt(payroll);
    $("staffCount").textContent = staff.length;
    $("staffPaid").textContent = fmt(paid);
    $("staffPending").textContent = fmt(payroll - paid);
    $("staffRecordCount").textContent = `${staff.length} ${staff.length === 1 ? "team member" : "team members"}`;
    $("staffEntries").innerHTML = staff.slice().sort((a, b) => a.name.localeCompare(b.name)).map((item) => `
      <tr><td>${safe(item.name)}</td><td>${safe(item.role)}</td><td>${item.age ? safe(item.age) : "—"}</td><td>${safe(displayDate(item.joining))}</td>
      <td>${fmt(item.salary)}</td><td>${fmt(item.bonus)}</td><td><span class="status-pill ${item.status === "Paid" ? "paid" : ""}">${safe(item.status)}</span></td><td>${rowActions("staff", item.id)}</td></tr>`).join("") || emptyRow(8, "No team members added yet.");
  }

  function renderExpenses() {
    const month = currentMonth();
    const expenses = state.expenses.slice().sort(byId);
    const monthExpenses = expenses.filter((item) => inMonth(item.date, month));
    const total = sum(monthExpenses, (item) => item.amount);
    $("expenseTotal").textContent = fmt(total);
    $("expenseTotalHeading").textContent = fmt(total);
    $("expenseCount").textContent = `${expenses.length} ${expenses.length === 1 ? "expense" : "expenses"}`;
    const categories = [...new Set(monthExpenses.map((item) => item.category))];
    $("expenseBreakdown").innerHTML = categories.map((category) => {
      const amount = sum(monthExpenses.filter((item) => item.category === category), (item) => item.amount);
      return `<div class="breakdown-row"><i></i><span>${safe(category)}</span><strong>${fmt(amount)}</strong></div>`;
    }).join("") || `<p class="subtitle">No expenses recorded for this month.</p>`;
    $("expenseTypes").innerHTML = ["Fixed", "Variable"].map((type) => {
      const amount = sum(monthExpenses.filter((item) => item.type === type), (item) => item.amount);
      return `<div><span>${type} expenses</span><strong>${fmt(amount)}</strong></div>`;
    }).join("");
    $("expenseEntries").innerHTML = expenses.map((item) => `<tr><td>${safe(displayDate(item.date))}</td><td>${safe(item.category)}</td><td>${safe(item.type)}</td><td>${safe(item.notes || "—")}</td><td>${fmt(item.amount)}</td><td>${rowActions("expense", item.id)}</td></tr>`).join("") || emptyRow(6, "No business expenses recorded yet.");
  }

  function renderProducts() {
    const products = state.products.slice().sort(byId);
    const monthProducts = products.filter((item) => inMonth(item.date, currentMonth()));
    const low = products.filter((item) => Number(item.stock) <= Number(item.threshold));
    const cost = sum(monthProducts, (item) => item.price);
    $("productCount").textContent = products.length;
    $("lowStockCount").textContent = low.length;
    $("productCost").textContent = fmt(cost);
    $("productCostHeading").textContent = fmt(cost);
    $("productRecordCount").textContent = `${products.length} ${products.length === 1 ? "product" : "products"}`;
    $("stockAlertTitle").textContent = low.length ? `${low.length} product${low.length === 1 ? "" : "s"} need a restock.` : "Your stock, at a glance.";
    $("stockAlertText").textContent = low.length
      ? `Check ${low.slice(0, 3).map((item) => item.name).join(", ")}${low.length > 3 ? ` and ${low.length - 3} more` : ""} before your next busy day.`
      : products.length ? "Everything is above its low-stock threshold. Keep tracking purchases to stay prepared." : "Add products to see what’s running low and when it’s time to reorder.";
    $("productEntries").innerHTML = products.map((item) => {
      const isLow = Number(item.stock) <= Number(item.threshold);
      return `<tr><td>${safe(item.name)}</td><td>${safe(item.category)}</td><td>${safe(item.quantity)} <small>(${fmt(item.price)})</small></td><td>${safe(displayDate(item.date))}</td><td>${safe(item.consumption)}</td><td>${safe(item.stock)}</td><td><span class="stock-pill ${isLow ? "low" : ""}">${isLow ? "Low stock" : "In stock"}</span></td><td>${rowActions("product", item.id)}</td></tr>`;
    }).join("") || emptyRow(8, "No products recorded yet.");
  }

  function renderReports() {
    const month = $("reportMonth").value || currentMonth();
    const data = monthRecords(month);
    const target = targetValues(month);
    const previousDate = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 2, 1);
    const previousMonth = `${previousDate.getFullYear()}-${String(previousDate.getMonth() + 1).padStart(2, "0")}`;
    const previousRevenue = monthRecords(previousMonth).revenue;
    const growth = previousRevenue === 0 ? null : ((data.revenue - previousRevenue) / previousRevenue) * 100;
    $("reportRevenue").textContent = fmt(data.revenue);
    $("reportExpenses").textContent = fmt(data.totalExpenses);
    $("reportProfit").textContent = fmt(data.net);
    $("reportProfit").className = `report-profit ${moneyClass(data.net)}`;
    $("reportGrowth").textContent = growth === null ? "No previous month comparison" : `${growth >= 0 ? "↑" : "↓"} ${Math.abs(growth).toFixed(1)}% vs previous month`;
    $("reportMargin").textContent = `${data.revenue ? (data.net / data.revenue * 100).toFixed(1) : "0.0"}% profit margin`;
    $("reportTarget").textContent = fmt(state.settings.desiredProfit);
    $("reportTargetNote").textContent = `${target.workingDays} working days this month`;
    $("reportDailyTarget").textContent = fmt(target.daily);
    $("reportWeeklyTarget").textContent = fmt(target.weekly);
    $("reportRemaining").textContent = fmt(target.remaining);
    $("reportWorkingDays").textContent = target.workingDays;
    $("reportProgress").style.width = `${target.progress}%`;
    $("reportTargetStatus").textContent = target.ahead && target.requiredRevenue > 0
      ? `You're ahead of your required revenue by ${fmt(data.revenue - target.requiredRevenue)}.`
      : `You're behind target by ${fmt(target.remaining)}.`;
    $("pnlRevenue").textContent = fmt(data.revenue);
    $("pnlPayroll").textContent = `− ${fmt(data.payroll)}`;
    $("pnlProducts").textContent = `− ${fmt(data.productCost)}`;
    $("pnlOperating").textContent = `− ${fmt(data.operating + data.dailyCosts)}`;
    $("pnlNet").textContent = fmt(data.net);
    $("pnlNet").className = moneyClass(data.net);
    drawReportCharts(month, data);
  }

  function emptyRow(columns, text) {
    return `<tr><td class="empty-cell" colspan="${columns}">${safe(text)}</td></tr>`;
  }

  function rowActions(type, id) {
    return `<span class="action-group"><button class="table-action" data-action="edit" data-type="${type}" data-id="${safe(id)}">Edit</button><button class="table-action delete" data-action="delete" data-type="${type}" data-id="${safe(id)}">Delete</button></span>`;
  }

  function chartContext(canvas) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const ratio = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = Math.round(rect.width * ratio);
    canvas.height = Math.round(rect.height * ratio);
    const ctx = canvas.getContext("2d");
    ctx.scale(ratio, ratio);
    return { ctx, width: rect.width, height: rect.height };
  }

  function drawBars(canvasId, series, options = {}) {
    const canvas = $(canvasId);
    if (!canvas) return;
    const chart = chartContext(canvas);
    if (!chart) return;
    const { ctx, width, height } = chart;
    const pad = { top: 10, right: 7, bottom: 23, left: 40 };
    const plotWidth = width - pad.left - pad.right;
    const plotHeight = height - pad.top - pad.bottom;
    const max = Math.max(1, ...series.flatMap((item) => [item.income, item.expenses]));
    const scaleMax = max * 1.12;
    const gridLines = 4;
    ctx.clearRect(0, 0, width, height);
    ctx.font = "8px DM Sans, sans-serif";
    ctx.textBaseline = "middle";
    for (let i = 0; i <= gridLines; i += 1) {
      const y = pad.top + (plotHeight / gridLines) * i;
      const amount = scaleMax * (1 - i / gridLines);
      ctx.strokeStyle = "#efeee9";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(width - pad.right, y);
      ctx.stroke();
      ctx.fillStyle = "#a7a49a";
      ctx.textAlign = "right";
      ctx.fillText(shortMoney(amount), pad.left - 7, y);
    }
    const groupWidth = plotWidth / Math.max(1, series.length);
    const barWidth = Math.max(2, Math.min(options.maxBar || 11, groupWidth * (series.length > 12 ? .27 : .28)));
    series.forEach((item, index) => {
      const center = pad.left + groupWidth * (index + .5);
      const incomeHeight = Math.max(item.income > 0 ? 1 : 0, (item.income / scaleMax) * plotHeight);
      const expenseHeight = Math.max(item.expenses > 0 ? 1 : 0, (item.expenses / scaleMax) * plotHeight);
      ctx.fillStyle = "#bda674";
      ctx.fillRect(center - barWidth - 1, pad.top + plotHeight - incomeHeight, barWidth, incomeHeight);
      ctx.fillStyle = "#d8d6cf";
      ctx.fillRect(center + 1, pad.top + plotHeight - expenseHeight, barWidth, expenseHeight);
      if (series.length <= 8 || index === 0 || index === series.length - 1 || index % Math.ceil(series.length / 7) === 0) {
        ctx.fillStyle = "#9c9990";
        ctx.textAlign = "center";
        ctx.fillText(item.label, center, height - 9);
      }
    });
  }

  function shortMoney(value) {
    if (value >= 100000) return `₹${(value / 100000).toFixed(value >= 1000000 ? 0 : 1)}L`;
    if (value >= 1000) return `₹${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k`;
    return `₹${Math.round(value)}`;
  }

  function drawOverviewChart(month) {
    const [year, monthNumber] = month.split("-").map(Number);
    const days = new Date(year, monthNumber, 0).getDate();
    const series = Array.from({ length: days }, (_, index) => {
      const date = `${month}-${String(index + 1).padStart(2, "0")}`;
      const rows = state.daily.filter((item) => item.date === date);
      return {
        label: index + 1,
        income: sum(rows, dailyTotal),
        expenses: expenseOnDate(date)
      };
    });
    drawBars("overviewChart", series);
  }

  function drawReportCharts(month, data) {
    const [year, monthNumber] = month.split("-").map(Number);
    const days = new Date(year, monthNumber, 0).getDate();
    const daily = Array.from({ length: days }, (_, index) => {
      const date = `${month}-${String(index + 1).padStart(2, "0")}`;
      const rows = state.daily.filter((item) => item.date === date);
      return { label: index + 1, income: sum(rows, dailyTotal), expenses: expenseOnDate(date) };
    });
    drawBars("reportDailyChart", daily);
    const weeks = Array.from({ length: Math.ceil(days / 7) }, (_, index) => {
      const firstDay = index * 7 + 1;
      const lastDay = Math.min(days, firstDay + 6);
      const selected = daily.slice(firstDay - 1, lastDay);
      return {
        label: `W${index + 1}`,
        income: sum(selected, (item) => item.income),
        expenses: sum(selected, (item) => item.expenses)
      };
    });
    drawBars("weeklyChart", weeks, { maxBar: 26 });
    drawCategoryChart(data);
  }

  function drawCategoryChart(data) {
    const canvas = $("categoryChart");
    const ctxInfo = chartContext(canvas);
    if (!ctxInfo) return;
    const { ctx, width, height } = ctxInfo;
    const values = [
      ...[...new Set(data.expenses.map((item) => item.category))].map((category) => ({
        label: category,
        value: sum(data.expenses.filter((item) => item.category === category), (item) => item.amount)
      })),
      { label: "Daily expenses", value: data.dailyCosts },
      { label: "Team payroll", value: data.payroll },
      { label: "Products", value: data.productCost }
    ].filter((item) => item.value > 0).sort((a, b) => b.value - a.value);
    const colors = ["#bca371", "#d0bd93", "#9d9a8f", "#72746d", "#d6d2c6", "#a48d5d", "#c3c0b5", "#9a7863"];
    ctx.clearRect(0, 0, width, height);
    const centerX = Math.min(width * .36, 155);
    const centerY = height / 2;
    const radius = Math.max(35, Math.min(64, height * .38));
    const innerRadius = radius * .62;
    const total = sum(values, (item) => item.value);
    let start = -Math.PI / 2;
    if (total === 0) {
      ctx.beginPath();
      ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
      ctx.strokeStyle = "#efeee9";
      ctx.lineWidth = radius - innerRadius;
      ctx.stroke();
    } else {
      values.forEach((item, index) => {
        const end = start + (item.value / total) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(centerX, centerY, (radius + innerRadius) / 2, start, end);
        ctx.strokeStyle = colors[index % colors.length];
        ctx.lineWidth = radius - innerRadius;
        ctx.stroke();
        start = end;
      });
    }
    ctx.fillStyle = "#373630";
    ctx.font = "600 12px DM Sans, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(shortMoney(total), centerX, centerY - 2);
    ctx.fillStyle = "#a09d94";
    ctx.font = "7px DM Sans, sans-serif";
    ctx.fillText("TOTAL COST", centerX, centerY + 13);
    $("categoryLegend").innerHTML = values.slice(0, 8).map((item, index) => `
      <div><i style="background:${colors[index % colors.length]}"></i><span>${safe(item.label)}</span><strong>${fmt(item.value)}</strong></div>
    `).join("") || `<p class="subtitle">No expenses recorded for this month.</p>`;
  }

  function updateDailyPreview() {
    const revenue = num("dailyCash") + num("dailyDigital");
    const expenses = num("dailyExpense") + num("dailyMisc");
    $("dailyPreviewRevenue").textContent = fmt(revenue);
    $("dailyPreviewExpense").textContent = fmt(expenses);
    $("dailyPreviewProfit").textContent = fmt(revenue - expenses);
    $("dailyPreviewProfit").className = moneyClass(revenue - expenses);
  }

  function resetForm(type) {
    const formConfig = {
      daily: ["dailyForm", "dailyId", "dailyFormTitle", "Add daily entry", "dailySubmit", "Save daily entry", "dailyCancel"],
      staff: ["staffForm", "staffId", "staffFormTitle", "Add a team member", "staffSubmit", "Add team member", "staffCancel"],
      expense: ["expenseForm", "expenseId", "expenseFormTitle", "Add an expense", "expenseSubmit", "Save expense", "expenseCancel"],
      product: ["productForm", "productId", "productFormTitle", "Record a purchase", "productSubmit", "Save product", "productCancel"]
    }[type];
    if (!formConfig) return;
    $(formConfig[0]).reset();
    $(formConfig[1]).value = "";
    $(formConfig[2]).textContent = formConfig[3];
    $(formConfig[4]).innerHTML = `${formConfig[5]} <span>→</span>`;
    $(formConfig[6]).hidden = true;
    if (type === "daily") {
      $("dailyDate").value = todayISO();
      $("dailyExpense").value = "0";
      $("dailyMisc").value = "0";
      updateDailyPreview();
    } else if (type === "staff") {
      $("staffJoining").value = todayISO();
      $("staffBonus").value = "0";
    } else if (type === "expense") {
      $("expenseDate").value = todayISO();
    } else if (type === "product") {
      $("productDate").value = todayISO();
      $("productThreshold").value = "2";
    }
  }

  function editRecord(type, id) {
    const collection = { daily: "daily", staff: "staff", expense: "expenses", product: "products" }[type];
    const record = state[collection].find((item) => item.id === id);
    if (!record) return showToast("That record could not be found.");
    const fields = {
      daily: { form: "dailyForm", title: "Edit daily entry", button: "Update daily entry", values: { dailyId: "id", dailyDate: "date", dailyCustomers: "customers", dailyCash: "cash", dailyDigital: "digital", dailyExpense: "expense", dailyMisc: "misc" } },
      staff: { form: "staffForm", title: "Edit team member", button: "Update team member", values: { staffId: "id", staffName: "name", staffAge: "age", staffRole: "role", staffSalary: "salary", staffJoining: "joining", staffBonus: "bonus", staffStatus: "status" } },
      expense: { form: "expenseForm", title: "Edit expense", button: "Update expense", values: { expenseId: "id", expenseCategory: "category", expenseAmount: "amount", expenseDate: "date", expenseType: "type", expenseNotes: "notes" } },
      product: { form: "productForm", title: "Edit product", button: "Update product", values: { productId: "id", productName: "name", productCategory: "category", productQuantity: "quantity", productPrice: "price", productDate: "date", productConsumption: "consumption", productStock: "stock", productThreshold: "threshold" } }
    }[type];
    Object.entries(fields.values).forEach(([inputId, key]) => { $(inputId).value = record[key] ?? ""; });
    $(fields.form === "dailyForm" ? "dailyFormTitle" : `${type}FormTitle`).textContent = fields.title;
    $(`${type}Submit`).innerHTML = `${fields.button} <span>→</span>`;
    $(`${type}Cancel`).hidden = false;
    if (type === "daily") updateDailyPreview();
    $(fields.form).scrollIntoView({ behavior: "smooth", block: "start" });
    if (window.innerWidth <= 820) $("sidebar").classList.remove("open");
  }

  function deleteRecord(type, id) {
    const collection = { daily: "daily", staff: "staff", expense: "expenses", product: "products" }[type];
    const record = state[collection].find((item) => item.id === id);
    if (!record || !window.confirm(`Delete this ${type === "daily" ? "daily entry" : type} permanently?`)) return;
    if (persist(() => { state[collection] = state[collection].filter((item) => item.id !== id); })) showToast("Record deleted.");
  }

  function bindForm(formId, type, collect) {
    $(formId).addEventListener("submit", (event) => {
      event.preventDefault();
      if (!$(formId).reportValidity()) return;
      const record = collect();
      const collection = { daily: "daily", staff: "staff", expense: "expenses", product: "products" }[type];
      const editingId = record.id;
      const success = persist(() => {
        if (editingId) {
          const index = state[collection].findIndex((item) => item.id === editingId);
          if (index < 0) throw new Error("The record could not be found.");
          state[collection][index] = record;
        } else {
          record.id = makeId();
          state[collection].push(record);
        }
      });
      if (success) {
        resetForm(type);
        showToast(editingId ? "Changes saved." : "Record added.");
      }
    });
    $(`${type}Cancel`).addEventListener("click", () => resetForm(type));
  }

  function navigate(page) {
    if (!$(`page-${page}`)) return;
    activePage = page;
    document.querySelectorAll(".page-section").forEach((section) => section.classList.toggle("active", section.id === `page-${page}`));
    document.querySelectorAll(".nav-link").forEach((button) => button.classList.toggle("active", button.dataset.page === page));
    $("breadcrumbCurrent").textContent = ({ dashboard: "Overview", daily: "Daily business", staff: "Team & payroll", expenses: "Expenses", inventory: "Products & stock", reports: "Reports" })[page];
    $("sidebar").classList.remove("open");
    if (page === "reports") renderReports();
    if (page === "dashboard") renderDashboard();
  }

  function csvEscape(value) {
    const text = String(value ?? "");
    return `"${text.replace(/"/g, '""')}"`;
  }

  function exportCsv() {
    const month = $("reportMonth").value || currentMonth();
    const data = monthRecords(month);
    const rows = [
      [`${state.profile ? state.profile.businessName : "Salon"} — Monthly Report`, month],
      [],
      ["Profit & Loss", "Amount (INR)"],
      ["Daily business revenue", data.revenue],
      ["Staff salaries & incentives", data.payroll],
      ["Salon products purchased", data.productCost],
      ["Daily expenses", data.dailyCosts],
      ["Monthly operating expenses", data.operating],
      ["Total expenses", data.totalExpenses],
      ["Net profit / loss", data.net],
      [],
      ["Date", "Customers", "Cash", "UPI / card", "Revenue", "Daily expenses", "Net"],
      ...data.daily.slice().sort(byId).map((item) => [
        item.date, item.customers, item.cash, item.digital, dailyTotal(item), dailyCostsFor(item), dailyTotal(item) - dailyCostsFor(item)
      ]),
      [],
      ["Expense date", "Category", "Type", "Notes", "Amount"],
      ...data.expenses.slice().sort(byId).map((item) => [item.date, item.category, item.type, item.notes, item.amount]),
      [],
      ["Product", "Category", "Date", "Quantity", "Purchase price", "Monthly consumption", "Remaining stock"],
      ...data.products.slice().sort(byId).map((item) => [item.name, item.category, item.date, item.quantity, item.price, item.consumption, item.stock])
    ];
    const content = `\uFEFF${rows.map((row) => row.map(csvEscape).join(",")).join("\r\n")}`;
    downloadBlob(content, `tony-guy-report-${month}.csv`, "text/csv;charset=utf-8");
    showToast("Your Excel-compatible monthly report is ready.");
  }

  function downloadBlob(content, filename, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function backupData() {
    const content = JSON.stringify({ ...state, version: 1, exportedAt: new Date().toISOString() }, null, 2);
    downloadBlob(content, `tony-guy-backup-${todayISO()}.json`, "application/json");
    showToast("Backup downloaded.");
  }

  function restoreData(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = JSON.parse(String(reader.result));
        if (!imported || !Array.isArray(imported.daily) || !Array.isArray(imported.staff) ||
            !Array.isArray(imported.expenses) || !Array.isArray(imported.products) ||
            !imported.settings || typeof imported.settings !== "object") {
          throw new Error("This file is not a valid salon backup.");
        }
        const restored = {
          daily: imported.daily,
          staff: imported.staff,
          expenses: imported.expenses,
          products: imported.products,
          profile: normalizeProfile(imported.profile) || state.profile,
          settings: {
            desiredProfit: Math.max(0, Number(imported.settings.desiredProfit) || 0),
            workingDays: Math.min(31, Math.max(1, Number(imported.settings.workingDays) || 26))
          }
        };
        if (!window.confirm("Restore this backup? Your current records in this browser will be replaced.")) return;
        if (persist(() => { state = restored; })) {
          $("desiredProfit").value = state.settings.desiredProfit;
          $("workingDays").value = state.settings.workingDays;
          $("dataModal").hidden = true;
          showToast("Backup restored successfully.");
        }
      } catch (error) {
        showToast(`Could not restore backup: ${error.message}`);
      }
    };
    reader.onerror = () => showToast("Could not read the selected backup file.");
    reader.readAsText(file);
  }

  function init() {
    const month = monthNow();
    $("dashboardMonth").value = month;
    $("reportMonth").value = month;
    populateCountryOptions();
    $("todayLabel").textContent = displayDate(todayISO(), { weekday: "short", day: "numeric", month: "short" });
    $("desiredProfit").value = state.settings.desiredProfit;
    $("workingDays").value = state.settings.workingDays;
    if (migratedAccountCode) {
      showRegistrationSuccess(migratedAccountCode, true);
    } else {
      showAuthMode(Object.keys(accounts).length ? "login" : "register");
    }
    resetForm("daily");
    resetForm("staff");
    resetForm("expense");
    resetForm("product");
    ["dailyCash", "dailyDigital", "dailyExpense", "dailyMisc"].forEach((id) => $(id).addEventListener("input", updateDailyPreview));
    bindForm("dailyForm", "daily", () => ({
      id: $("dailyId").value,
      date: $("dailyDate").value,
      customers: num("dailyCustomers"),
      cash: num("dailyCash"),
      digital: num("dailyDigital"),
      expense: num("dailyExpense"),
      misc: num("dailyMisc")
    }));
    bindForm("staffForm", "staff", () => ({
      id: $("staffId").value,
      name: $("staffName").value.trim(),
      age: $("staffAge").value ? num("staffAge") : "",
      role: $("staffRole").value.trim(),
      salary: num("staffSalary"),
      joining: $("staffJoining").value,
      bonus: num("staffBonus"),
      status: $("staffStatus").value
    }));
    bindForm("expenseForm", "expense", () => ({
      id: $("expenseId").value,
      category: $("expenseCategory").value,
      amount: num("expenseAmount"),
      date: $("expenseDate").value,
      type: $("expenseType").value,
      notes: $("expenseNotes").value.trim()
    }));
    bindForm("productForm", "product", () => ({
      id: $("productId").value,
      name: $("productName").value.trim(),
      category: $("productCategory").value,
      quantity: num("productQuantity"),
      price: num("productPrice"),
      date: $("productDate").value,
      consumption: num("productConsumption"),
      stock: num("productStock"),
      threshold: num("productThreshold")
    }));

    document.querySelectorAll(".nav-link").forEach((button) => button.addEventListener("click", () => navigate(button.dataset.page)));
    document.querySelectorAll("[data-navigate]").forEach((button) => button.addEventListener("click", () => navigate(button.dataset.navigate)));
    document.querySelectorAll("tbody").forEach((tbody) => tbody.addEventListener("click", (event) => {
      const button = event.target.closest("[data-action]");
      if (!button) return;
      if (button.dataset.action === "edit") editRecord(button.dataset.type, button.dataset.id);
      if (button.dataset.action === "delete") deleteRecord(button.dataset.type, button.dataset.id);
    }));
    $("dashboardMonth").addEventListener("change", () => {
      $("reportMonth").value = currentMonth();
      renderAll();
    });
    $("reportMonth").addEventListener("change", renderReports);
    ["desiredProfit", "workingDays"].forEach((id) => $(id).addEventListener("change", () => {
      const desiredProfit = Math.max(0, num("desiredProfit"));
      const workingDays = Math.min(31, Math.max(1, Math.floor(num("workingDays") || 1)));
      $("desiredProfit").value = desiredProfit;
      $("workingDays").value = workingDays;
      if (persist(() => { state.settings = { desiredProfit, workingDays }; })) showToast("Your revenue target has been updated.");
    }));
    $("mobileMenu").addEventListener("click", () => $("sidebar").classList.toggle("open"));
    $("editProfileButton").addEventListener("click", openProfileEditor);
    $("logoutButton").addEventListener("click", logOut);
    $("headerLogoutButton").addEventListener("click", logOut);
    $("openDashboardButton").addEventListener("click", () => openDashboard(activeAccountCode || migratedAccountCode));
    document.querySelectorAll("[data-auth-mode]").forEach((button) => button.addEventListener("click", () => showAuthMode(button.dataset.authMode)));
    $("profileCancel").addEventListener("click", closeProfileEditor);
    $("profileBusinessName").addEventListener("input", () => {
      $("setupBusinessPreview").textContent = $("profileBusinessName").value.trim() || "Our Business";
    });
    $("businessProfileForm").addEventListener("submit", (event) => {
      event.preventDefault();
      if (!$("businessProfileForm").reportValidity()) return;
      const country = COUNTRY_CALLING_CODES.find((item) => item.region === $("profileCountryCode").value);
      const localPhone = $("profilePhone").value.trim();
      const localDigits = localPhone.replace(/\D/g, "").length;
      if (!country || !/^[0-9(). -]+$/.test(localPhone) || localDigits + country.dialCode.replace(/\D/g, "").length < 7 ||
          localDigits + country.dialCode.replace(/\D/g, "").length > 15) {
        $("profileError").textContent = "Enter a valid local number with 7–15 digits including the calling code.";
        $("profilePhone").setCustomValidity("Enter a valid phone number for the selected country.");
        $("profilePhone").reportValidity();
        return;
      }
      const profile = normalizeProfile({
        businessName: $("profileBusinessName").value,
        ownerName: $("profileOwnerName").value,
        phone: `${country.dialCode} ${localPhone}`,
        countryRegion: country.region
      });
      if (!profile) {
        $("profileError").textContent = "Enter a valid phone number with 7–15 digits including the calling code.";
        $("profilePhone").setCustomValidity("Enter a valid phone number with 7–15 digits.");
        $("profilePhone").reportValidity();
        return;
      }
      $("profilePhone").setCustomValidity("");
      const editing = !$("profileCancel").hidden;
      if (editing) {
        if (persist(() => { state.profile = profile; })) {
          closeProfileEditor();
          showToast("Business details saved.");
        }
        return;
      }

      const lastFour = localPhone.replace(/\D/g, "").slice(-4);
      const accountCode = generateAccountCode(profile.businessName, lastFour);
      if (accounts[accountCode]) {
        $("profileError").textContent = "That account code is already registered in this browser. Log in with the existing code instead.";
        return;
      }
      const startingState = Object.keys(accounts).length
        ? structuredClone(DEFAULT_STATE)
        : JSON.parse(JSON.stringify(legacyState));
      const newAccount = { ...startingState, profile };
      const previousAccounts = JSON.stringify(accounts);
      try {
        accounts[accountCode] = newAccount;
        saveAccounts();
        state = newAccount;
        activeAccountCode = accountCode;
        showRegistrationSuccess(accountCode, false);
      } catch (error) {
        accounts = JSON.parse(previousAccounts);
        $("profileError").textContent = `Could not create your account: ${error.message}`;
      }
    });
    $("loginForm").addEventListener("submit", (event) => {
      event.preventDefault();
      if (!$("loginForm").reportValidity()) return;
      const code = $("loginCode").value.trim().toLowerCase();
      if (!accounts[code]) {
        $("loginError").textContent = "Account not found. Check the code or register a new salon account.";
        return;
      }
      openDashboard(code);
    });
    $("forgotCodeButton").addEventListener("click", showCodeRecovery);
    $("cancelRecoveryButton").addEventListener("click", () => showAuthMode("login"));
    $("recoveryForm").addEventListener("submit", (event) => {
      event.preventDefault();
      if (!$("recoveryForm").reportValidity()) return;
      const phoneDigits = $("recoveryPhone").value.replace(/\D/g, "");
      if (phoneDigits.length < 7 || phoneDigits.length > 15) {
        $("recoveryError").textContent = "Enter the full phone number, including its country calling code.";
        return;
      }

      const matches = Object.entries(accounts).filter(([, account]) =>
        account.profile.phone.replace(/\D/g, "") === phoneDigits
      );
      if (matches.length !== 1) {
        $("recoveryError").textContent = matches.length
          ? "More than one salon account uses this number. Contact your salon administrator for help."
          : "No salon account with that phone number was found in this browser.";
        return;
      }

      const [oldCode, account] = matches[0];
      let newCode;
      try {
        newCode = generateRecoveryCode(account.profile.businessName);
        const previousAccounts = accounts;
        accounts = { ...accounts };
        delete accounts[oldCode];
        accounts[newCode] = account;
        try {
          saveAccounts();
        } catch (error) {
          accounts = previousAccounts;
          throw error;
        }
      } catch (error) {
        $("recoveryError").textContent = `Could not update your account code: ${error.message}`;
        return;
      }

      $("recoveredCode").textContent = newCode;
      $("recoveryForm").hidden = true;
      $("recoverySuccess").hidden = false;
      $("setupEyebrow").textContent = "NEW ACCOUNT CODE";
      $("setupTitle").innerHTML = "Your code is <em>updated.</em>";
      $("setupIntro").textContent = "Save your new code before continuing.";
      $("returnToLoginButton").focus();
    });
    $("returnToLoginButton").addEventListener("click", () => {
      const newCode = $("recoveredCode").textContent;
      showAuthMode("login");
      $("loginCode").value = newCode;
    });
    $("loginCode").addEventListener("input", () => { $("loginError").textContent = ""; });
    $("profilePhone").addEventListener("input", () => {
      $("profilePhone").setCustomValidity("");
      $("profileError").textContent = "";
    });
    $("profileCountryCode").addEventListener("change", () => {
      $("profilePhone").setCustomValidity("");
      $("profileError").textContent = "";
    });
    $("backupButton").addEventListener("click", () => { $("dataModal").hidden = false; });
    $("modalClose").addEventListener("click", () => { $("dataModal").hidden = true; });
    $("dataModal").addEventListener("click", (event) => { if (event.target === $("dataModal")) $("dataModal").hidden = true; });
    $("backupDownload").addEventListener("click", backupData);
    $("restoreButton").addEventListener("click", () => $("restoreFile").click());
    $("restoreFile").addEventListener("change", (event) => {
      if (event.target.files && event.target.files[0]) restoreData(event.target.files[0]);
      event.target.value = "";
    });
    $("exportCsv").addEventListener("click", exportCsv);
    $("printReport").addEventListener("click", () => window.print());
    window.addEventListener("resize", () => {
      if (activePage === "dashboard") drawOverviewChart(currentMonth());
      if (activePage === "reports") renderReports();
    });
    renderAll();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
