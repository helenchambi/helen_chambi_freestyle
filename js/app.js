let appData = { events: [], posts: [], trends: [], people: [], profile: { history: [] } };
let map, markers, ascending = true, placing = false;
const $ = (s) => document.querySelector(s);
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/* ---------- Almacenamiento local (prototipo sin servidor) ---------- */
const COMMENTS_KEY = "cypherlp_comments", RESULTS_KEY = "cypherlp_results", FOLLOW_KEY = "cypherlp_follow", LIVE_KEY = "cypherlp_live", POSTS_KEY = "cypherlp_posts", REG_KEY = "cypherlp_reg";
const LIVE_HOURS = 3; // un cypher reportado pasa a "terminado" tras 3 h
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
let live = load(LIVE_KEY, []).filter((r) => Date.now() - r.createdAt < 24 * 3600e3);
const isLive = (r) => !r.ended && Date.now() - r.createdAt < LIVE_HOURS * 3600e3;
const visibleLive = () => live.filter((r) => Date.now() - r.createdAt < 12 * 3600e3);
const ago = (r) => {
  const m = Math.floor((Date.now() - r.createdAt) / 60000);
  return m < 1 ? "hace un momento" : m < 60 ? `hace ${m} min` : `hace ${Math.floor(m / 60)} h`;
};

/* ---------- Navegación ---------- */
document.querySelectorAll("[data-page]").forEach((b) =>
  b.addEventListener("click", (e) => { e.preventDefault(); navigate(b.dataset.page); }),
);
function setActiveNav(id) {
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.page === id));
}
function navigate(id) {
  if (!document.getElementById(id)) id = "inicio";
  document.querySelectorAll("main > .page").forEach((s) => s.classList.toggle("active", s.id === id));
  setActiveNav(id);
  if (location.hash !== "#" + id) history.replaceState(null, "", "#" + id);
  window.scrollTo({ top: 0 });
  if (id === "radar" && map) setTimeout(() => map.invalidateSize(), 50);
}
window.addEventListener("hashchange", () => navigate(location.hash.slice(1)));

async function init() {
  try {
    appData = window.DATA || (await (await fetch("data/data.json")).json());
    renderHome();
    renderRadar();
    renderBattles();
    renderConnect();
    renderProfile();
    initMap();
    initLive();
    updateCounts();
    navigate(location.hash.slice(1) || "inicio");
    setInterval(refreshLive, 60000); // actualiza "en curso" / "terminado"
  } catch (e) {
    console.error(e);
    console.warn("No se pudieron cargar los datos.");
  }
}
function button(label, fn, cls = "plain-button") {
  const b = document.createElement("button");
  b.className = cls;
  b.textContent = label;
  b.addEventListener("click", fn);
  return b;
}

/* ---------- Orden por proximidad real ---------- */
function dayDiff(day) {
  if (day === "HOY") return 0;
  const names = ["DOMINGO", "LUNES", "MARTES", "MIÉRCOLES", "JUEVES", "VIERNES", "SÁBADO"];
  const t = names.indexOf(day);
  return t < 0 ? 99 : (t - new Date().getDay() + 7) % 7 || 7;
}
const sortKey = (e) => {
  const [h, m] = e.time.split(":").map(Number);
  return dayDiff(e.day) * 1440 + h * 60 + m;
};
const byDate = () => [...appData.events].sort((a, b) => sortKey(a) - sortKey(b));

/* ---------- Inicio ---------- */
function updateCounts() {
  const nLive = live.filter(isLive).length;
  $("#count-battles").textContent = appData.events.filter((e) => e.type === "batalla").length;
  $("#count-cyphers").textContent = appData.events.filter((e) => e.type === "cypher").length + nLive;
  $("#count-live").textContent = nLive;
}
function renderHome() {
  $("#home-events").replaceChildren(
    ...byDate().slice(0, 3).map((e) => {
      const c = document.createElement("article");
      c.className = "home-card";
      c.innerHTML = `<img src="${e.image}" alt="Afiche ${e.name}"><h3>${e.name}</h3><p>${e.day} · ${e.time} · ${e.place}</p>`;
      c.append(button("VER DETALLE", () => { navigate("radar"); focusEvent(e); }));
      return c;
    }),
  );
}

/* ---------- Radar ---------- */
function visibleItems() {
  const types = [...document.querySelectorAll(".type-filter:checked")].map((i) => i.value);
  const zone = $("#zone-filter").value;
  return [...visibleLive(), ...byDate()].filter((e) => types.includes(e.type) && (zone === "todas" || e.zone === zone));
}
function liveCard(r) {
  const on = isLive(r), c = document.createElement("article");
  c.className = "radar-card " + (on ? "is-live" : "is-ended");
  c.innerHTML = `<span class="badge ${on ? "on" : "off"}">${on ? "● EN CURSO" : "TERMINADO"}</span>
    <h3>${esc(r.place)}</h3><p>Reportado ${ago(r)} · ${r.time}</p>`;
  const row = document.createElement("div");
  row.className = "card-actions";
  row.append(button("VER EN MAPA", () => focusEvent(r)));
  if (on) row.append(button("YA TERMINÓ", () => { r.ended = true; save(LIVE_KEY, live); refreshLive(); }));
  c.append(row);
  return c;
}
function eventCard(e) {
  const c = document.createElement("article");
  c.className = "radar-card";
  c.innerHTML = `<h3>${e.name}</h3><p>${e.day} · ${e.time}</p>
    <div class="radar-extra" hidden><p>${e.description}</p><p><strong>Lugar:</strong> ${e.place}</p><p><strong>Zona:</strong> ${e.zone}</p></div>`;
  const extra = c.querySelector(".radar-extra");
  const btn = button("VER DETALLE", () => {
    const opening = extra.hidden;
    extra.hidden = !opening;
    btn.textContent = opening ? "VER MENOS" : "VER DETALLE";
    if (opening) focusEvent(e);
  });
  c.append(btn);
  return c;
}
function renderRadar() {
  const items = visibleItems();
  $("#radar-list").replaceChildren(
    ...(items.length
      ? items.map((e) => (e.type === "envivo" ? liveCard(e) : eventCard(e)))
      : [Object.assign(document.createElement("p"), { textContent: "No hay resultados con estos filtros." })]),
  );
}
function refreshLive() {
  renderRadar();
  updateMarkers();
  updateCounts();
}

/* ---------- Mapa ---------- */
function initMap() {
  if (!window.L) return;
  map = L.map("map").setView([-16.5, -68.132], 13);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap" }).addTo(map);
  markers = L.featureGroup().addTo(map);
  updateMarkers();
  $("#map-home").addEventListener("click", () => map.setView([-16.5, -68.132], 13));
  map.on("click", (ev) => { if (placing) addLive(ev.latlng.lat, ev.latlng.lng); });
}
function popupHtml(e) {
  if (e.type === "envivo")
    return `<b>${esc(e.place)}</b><br>${isLive(e) ? "● EN CURSO" : "TERMINADO"}<br>Reportado ${ago(e)}`;
  return `<b>${e.name}</b><br>${e.day} · ${e.time}<br>${e.place}`;
}
function updateMarkers() {
  if (!markers) return;
  markers.clearLayers();
  visibleItems().forEach((e) => {
    const opts = e.type === "envivo"
      ? { icon: L.divIcon({ className: "live-pin" + (isLive(e) ? "" : " off"), html: "<span></span>", iconSize: [22, 22] }) }
      : {};
    L.marker([e.lat, e.lng], opts).bindPopup(popupHtml(e)).addTo(markers);
  });
}
function focusEvent(e) {
  if (!map) return;
  map.setView([e.lat, e.lng], 16);
  markers.eachLayer((m) => {
    const p = m.getLatLng();
    if (p.lat === e.lat && p.lng === e.lng) m.openPopup();
  });
}

/* ---------- "Estamos aquí" ---------- */
function setPlacing(on) {
  placing = on;
  $("#here-hint").hidden = !on;
  $("#here-btn").innerHTML = on ? "CANCELAR" : '<i class="iconoir-map-pin"></i> ESTAMOS AQUÍ';
  $("#map").classList.toggle("placing", on);
}
function initLive() {
  document.querySelectorAll(".type-filter").forEach((i) => i.addEventListener("change", refreshLive));
  $("#zone-filter").addEventListener("change", refreshLive);
  $("#here-btn").addEventListener("click", () => setPlacing(!placing));
  $("#here-gps").addEventListener("click", () => {
    if (!navigator.geolocation) return alert("Tu navegador no permite usar la ubicación. Toca el mapa.");
    navigator.geolocation.getCurrentPosition(
      (p) => addLive(p.coords.latitude, p.coords.longitude),
      () => alert("No se pudo obtener tu ubicación. Toca el mapa para marcar el punto."),
    );
  });
}
function addLive(lat, lng) {
  const place = prompt("¿Dónde están? (ej: Prado, frente a Broso)", "");
  if (place === null) return;
  const now = new Date();
  live.unshift({
    id: "live-" + now.getTime(), type: "envivo", place: place.trim() || "Cypher en curso",
    lat, lng, zone: lat < -16.52 ? "sur" : "centro",
    createdAt: now.getTime(), time: now.toTimeString().slice(0, 5), ended: false,
  });
  save(LIVE_KEY, live);
  setPlacing(false);
  document.querySelector('.type-filter[value="envivo"]').checked = true;
  refreshLive();
  focusEvent(live[0]);
}

/* ---------- Batallas ---------- */
function renderBattles() {
  const search = $("#battle-search");
  const draw = () => {
    const q = search.value.toLowerCase();
    const list = byDate().filter((e) => e.type === "batalla" && `${e.name} ${e.place} ${e.zone}`.toLowerCase().includes(q));
    $("#battle-results").replaceChildren(
      ...(ascending ? list : [...list].reverse()).map((e) => {
        const row = document.createElement("article");
        row.className = "battle-row";
        row.innerHTML = `<div><h3>${e.name}</h3><p>${e.day} · ${e.time} · ${e.description}</p></div>`;
        row.append(button("VER", () => showFeature(e)));
        return row;
      }),
    );
    if (list.length) showFeature(ascending ? list[0] : list[list.length - 1]);
    else $("#battle-feature").textContent = "No se encontraron batallas.";
  };
  search.addEventListener("input", draw);
  $("#sort-battles").addEventListener("click", () => {
    ascending = !ascending;
    $("#sort-battles").textContent = ascending ? "ORDENAR: MÁS PRÓXIMOS" : "ORDENAR: MÁS LEJANOS";
    draw();
  });
  draw();
}
function showFeature(e) {
  const done = load(REG_KEY, []).some((r) => r.id === e.id);
  $("#battle-feature").innerHTML =
    `<img src="${e.image}" alt="Afiche ${e.name}"><h2>${e.name}</h2><p>${e.day} · ${e.time} · ${e.place}</p><div class="feature-actions"><button id="locate-event">VER UBICACIÓN</button><button id="register-event" ${done ? "disabled" : ""}>${done ? "INSCRITO ✓" : "INSCRIBIRME"}</button></div>`;
  $("#locate-event").addEventListener("click", () => { navigate("radar"); focusEvent(e); });
  $("#register-event").addEventListener("click", () => {
    const n = prompt("Tu nombre de MC:");
    if (!n || !n.trim()) return;
    save(REG_KEY, [...load(REG_KEY, []), { id: e.id, name: n.trim() }]);
    showFeature(e);
  });
}

/* ---------- Conecta ---------- */
const userPosts = load(POSTS_KEY, []);
const sessionPosts = []; // publicaciones con archivo: solo durante la sesión
let feedFilter = null; // al tocar "VER VIDEOS" de un MC se filtra el feed
const postKey = (p) => `${p.user}|${p.text}`;
function postCard(p) {
  const c = document.createElement("article");
  c.className = "post-card";
  const copy = document.createElement("div");
  copy.innerHTML = `<div class="post-user"><span class="mini-user">○</span>${esc(p.user)}</div><p>${esc(p.text)}</p>`;
  c.append(copy);
  if (p.video || p.image) {
    const media = document.createElement("div");
    media.className = "play-tile";
    if (p.video) {
      const v = document.createElement("video");
      Object.assign(v, { src: p.video, controls: true, playsInline: true, preload: "metadata" });
      media.append(v);
    } else {
      const i = document.createElement("img");
      Object.assign(i, { src: p.image, alt: p.text });
      media.append(i);
    }
    c.append(media);
  }
  // Comentarios (se guardan en el navegador)
  const key = postKey(p), list = () => load(COMMENTS_KEY, {})[key] || [];
  const panel = document.createElement("div"), form = document.createElement("form");
  panel.className = "comments";
  panel.hidden = true;
  form.className = "comment-form";
  form.innerHTML = '<input placeholder="Escribe un comentario" maxlength="120" required><button>ENVIAR</button>';
  const toggle = button("", () => { panel.hidden = !panel.hidden; });
  const paint = () => {
    toggle.textContent = `COMENTARIOS (${list().length})`;
    panel.replaceChildren(
      ...list().map((m) => Object.assign(document.createElement("p"), { className: "comment", innerHTML: `<b>${esc(m.user)}:</b> ${esc(m.text)}` })),
      form,
    );
  };
  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const input = form.querySelector("input"), all = load(COMMENTS_KEY, {});
    all[key] = [...(all[key] || []), { user: "MATEO", text: input.value.trim() }];
    save(COMMENTS_KEY, all);
    input.value = "";
    paint();
  });
  paint();
  c.append(toggle, panel);
  return c;
}
function drawFeed() {
  const bar = $("#feed-filter");
  bar.hidden = !feedFilter;
  bar.replaceChildren();
  if (feedFilter) bar.append(Object.assign(document.createElement("span"), { textContent: `VIDEOS DE ${feedFilter.toUpperCase()}` }), button("VER TODO", () => { feedFilter = null; drawFeed(); }));
  const all = [...sessionPosts, ...userPosts, ...appData.posts].filter((p) => !feedFilter || p.user.toLowerCase() === feedFilter.toLowerCase());
  $("#feed").replaceChildren(...all.map(postCard));
}
function renderConnect() {
  $("#trends-list").replaceChildren(
    ...appData.trends.map((t) => {
      const li = document.createElement("li");
      li.innerHTML = `${t.title}<small>${t.views}</small>`;
      return li;
    }),
  );
  $("#people").replaceChildren(
    ...appData.people.map((n) => {
      const p = document.createElement("div");
      p.className = "person";
      const s = (appData.peopleStats || {})[n] || { battles: 0, wins: 0 };
      const pro = s.wins >= 5;
      p.innerHTML = `<i class="iconoir-user person-icon"></i><span><b>${esc(n)}</b><small>${s.battles} batallas · ${s.wins} victorias</small>${pro ? '<em class="pro">MC CON EXPERIENCIA</em>' : ""}</span>`;
      const following = () => load(FOLLOW_KEY, []).includes(n);
      const b = document.createElement("button");
      b.className = "follow-btn";
      const paint = () => {
        b.textContent = following() ? "SIGUIENDO ✓" : "SEGUIR";
        b.classList.toggle("on", following());
        b.setAttribute("aria-pressed", following());
      };
      b.addEventListener("click", () => {
        const list = load(FOLLOW_KEY, []);
        save(FOLLOW_KEY, following() ? list.filter((x) => x !== n) : [...list, n]);
        paint();
      });
      paint();
      const acts = document.createElement("div");
      acts.className = "person-actions";
      if (pro) acts.append(button("VER VIDEOS", () => { feedFilter = n; drawFeed(); $("#feed-filter").scrollIntoView({ behavior: "smooth" }); }, "follow-btn alt"));
      acts.append(b);
      p.append(acts);
      return p;
    }),
  );
  $("#next-list").replaceChildren(
    ...byDate().slice(0, 3).map((e) => {
      const li = document.createElement("li");
      li.innerHTML = `${e.name}<small>${e.day} · ${e.time} · ${e.place}</small>`;
      li.addEventListener("click", () => { navigate("radar"); focusEvent(e); });
      return li;
    }),
  );
  drawFeed();
  $("#post-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = $("#post-input"), value = input.value.trim();
    if (!value) return;
    userPosts.unshift({ user: "MATEO", text: value });
    save(POSTS_KEY, userPosts); // el texto persiste al recargar
    drawFeed();
    input.value = "";
  });
}

/* ---------- Perfil ---------- */
function renderProfile() {
  const h = [...appData.profile.history, ...load(RESULTS_KEY, [])];
  $("#st-battles").textContent = h.length;
  $("#st-wins").textContent = h.filter((x) => x.result === "VICTORIA").length;
  $("#st-losses").textContent = h.filter((x) => x.result === "DERROTA").length;
  $("#battle-names").replaceChildren(...appData.events.filter((e) => e.type === "batalla").map((e) => Object.assign(document.createElement("option"), { value: e.name })));
  const box = $("#history");
  box.querySelectorAll(".hist-row").forEach((x) => x.remove());
  box.append(
    ...[...h].reverse().map((x) => {
      const d = document.createElement("div");
      d.className = "hist-row";
      d.innerHTML = `<b>${esc(x.name)}</b><span>${esc(x.result)}</span>`;
      return d;
    }),
  );
}
$("#add-result").addEventListener("click", () => { $("#result-form").hidden = !$("#result-form").hidden; });
$("#result-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = $("#result-name").value.trim();
  if (!name) return;
  save(RESULTS_KEY, [...load(RESULTS_KEY, []), { name: name.toUpperCase(), result: $("#result-type").value }]);
  e.target.reset();
  e.target.hidden = true;
  renderProfile();
});
document.querySelector(".avatar-outline").addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); navigate("perfil"); }
});
$("#edit-profile").addEventListener("click", () => {
  const name = prompt("Nombre del perfil:", $("#profile-name").textContent);
  if (name && name.trim()) $("#profile-name").textContent = name.trim().toUpperCase();
});
$("#upload-file").addEventListener("change", (e) => {
  const f = e.target.files[0], box = $("#upload-preview");
  $("#upload-name").textContent = f ? f.name : "";
  box.replaceChildren();
  if (!f) return;
  const url = URL.createObjectURL(f);
  const el = document.createElement(f.type.startsWith("video") ? "video" : "img");
  el.src = url;
  if (el.tagName === "VIDEO") el.controls = true;
  box.append(el);
});
$("#upload-button").addEventListener("click", () => {
  const f = $("#upload-file").files[0];
  if (!f) return ($("#upload-name").textContent = "Selecciona primero una imagen o un video.");
  const url = URL.createObjectURL(f);
  sessionPosts.unshift({ user: "MATEO", text: f.name, [f.type.startsWith("video") ? "video" : "image"]: url });
  drawFeed();
  $("#upload-name").textContent = "Publicado en CONECTA (solo en esta sesión).";
  $("#upload-preview").replaceChildren();
  $("#upload-file").value = "";
  navigate("conecta");
});
init();
