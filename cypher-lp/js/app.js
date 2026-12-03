let appData = { events: [], posts: [], trends: [], people: [] };
let map,
  markers,
  ascending = true;
const $ = (s) => document.querySelector(s);
document.querySelectorAll("[data-page]").forEach((b) =>
  b.addEventListener("click", (e) => {
    e.preventDefault();
    navigate(b.dataset.page);
  }),
);
function setActiveNav(id) {
  document
    .querySelectorAll(".nav-btn")
    .forEach((b) => b.classList.toggle("active", b.dataset.page === id));
}
function navigate(id) {
  if (!document.getElementById(id)) id = "inicio";
  document
    .querySelectorAll("main > .page")
    .forEach((s) => s.classList.toggle("active", s.id === id));
  setActiveNav(id);
  if (location.hash !== "#" + id) history.replaceState(null, "", "#" + id);
  window.scrollTo({ top: 0 });
  if (id === "radar" && map) setTimeout(() => map.invalidateSize(), 50);
}
window.addEventListener("hashchange", () => navigate(location.hash.slice(1)));
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
async function init() {
  try {
    appData = window.DATA || (await (await fetch("data/data.json")).json());
    renderHome();
    renderRadar();
    renderBattles();
    renderConnect();
    initMap();
    navigate(location.hash.slice(1) || "inicio");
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
function renderHome() {
  const battles = appData.events.filter((e) => e.type === "batalla");
  $("#count-battles").textContent = battles.length;
  $("#count-cyphers").textContent = appData.events.filter(
    (e) => e.type === "cypher",
  ).length;
  $("#home-events").replaceChildren(
    ...appData.events.slice(0, 3).map((e) => {
      const c = document.createElement("article");
      c.className = "home-card";
      c.innerHTML = `<img src="${e.image}" alt="Afiche ${e.name}"><h3>${e.name}</h3><p>${e.day} · ${e.time} · ${e.place}</p>`;
      c.append(
        button("VER DETALLE", () => {
          navigate("radar");
          focusEvent(e);
        }),
      );
      return c;
    }),
  );
}

function renderRadar() {
  const list = $("#radar-list");

  list.replaceChildren(
    ...appData.events.map((e) => {
      const c = document.createElement("article");
      c.className = "radar-card";

      c.innerHTML = `
        <h3>${e.name}</h3>
        <p>${e.day} · ${e.time}</p>

        <div class="radar-extra" hidden>
          <p>${e.description}</p>
          <p><strong>Lugar:</strong> ${e.place}</p>
          <p><strong>Zona:</strong> ${e.zone}</p>
        </div>
      `;

      const extra = c.querySelector(".radar-extra");

      const btn = button("VER DETALLE", () => {
        const opening = extra.hidden;
               

        extra.hidden = !opening;

        btn.textContent = opening ? "VER MENOS" : "VER DETALLE";

        if (opening) {
          focusEvent(e);
        }
      });

      c.append(btn);

      return c;
    }),
  );
}

function initMap() {
  if (!window.L) return;
  map = L.map("map").setView([-16.5, -68.132], 13);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap",
  }).addTo(map);
  markers = L.featureGroup().addTo(map);
  updateMarkers();
  document
    .querySelectorAll(".type-filter")
    .forEach((i) => i.addEventListener("change", updateMarkers));
  $("#zone-filter").addEventListener("change", updateMarkers);
  $("#map-home").addEventListener("click", () =>
    map.setView([-16.5, -68.132], 13),
  );
}
function updateMarkers() {
  if (!markers) return;
  markers.clearLayers();
  const types = [...document.querySelectorAll(".type-filter:checked")].map(
      (i) => i.value,
    ),
    zone = $("#zone-filter").value;
  appData.events
    .filter(
      (e) => types.includes(e.type) && (zone === "todas" || e.zone === zone),
    )
    .forEach((e) =>
      L.marker([e.lat, e.lng])
        .bindPopup(`<b>${e.name}</b><br>${e.day} · ${e.time}<br>${e.place}`)
        .addTo(markers),
    );
}
function focusEvent(e) {
  if (!map) return;
  map.setView([e.lat, e.lng], 16);
  markers.eachLayer((m) => {
    const p = m.getLatLng();
    if (p.lat === e.lat && p.lng === e.lng) m.openPopup();
  });
}
function renderBattles() {
  const search = $("#battle-search");
  const draw = () => {
    const q = search.value.toLowerCase(),
      list = appData.events.filter(
        (e) =>
          e.type === "batalla" &&
          `${e.name} ${e.place} ${e.zone}`.toLowerCase().includes(q),
      );
    $("#battle-results").replaceChildren(
      ...(ascending ? list : [...list].reverse()).map((e) => {
        const row = document.createElement("article");
        row.className = "battle-row";
        row.innerHTML = `<div><h3>${e.name}</h3><p>${e.day} · ${e.time} · ${e.description}</p></div>`;
        row.append(button("VER", () => showFeature(e)));
        return row;
      }),
    );
    if (list.length) showFeature(list[0]);
    else $("#battle-feature").textContent = "No se encontraron batallas.";
  };
  search.addEventListener("input", draw);
  $("#sort-battles").addEventListener("click", () => {
    ascending = !ascending;
    $("#sort-battles").textContent = ascending
      ? "ORDENAR: MÁS PRÓXIMOS"
      : "ORDENAR: RECIENTES";
    draw();
  });
  draw();
}
function showFeature(e) {
  $("#battle-feature").innerHTML =
    `<img src="${e.image}" alt="Afiche ${e.name}"><h2>${e.name}</h2><p>${e.day} · ${e.time} · ${e.place}</p><div class="feature-actions"><button id="locate-event">VER UBICACIÓN</button><button id="register-event">INSCRIBIRME</button></div>`;
  $("#locate-event").addEventListener("click", () => {
    navigate("radar");
    focusEvent(e);
  });
  $("#register-event").addEventListener("click", () =>
    alert(
      "Para activar inscripciones reales hace falta un formulario y una base de datos.",
    ),
  );
}

function renderConnect() {
  const trends = $("#trends-list");

  trends.replaceChildren(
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
      p.innerHTML = `<i class="iconoir-user person-icon"></i><span>${n}</span>`;
      return p;
    }),
  );

  const draw = () =>
    $("#feed").replaceChildren(
      ...appData.posts.map((p) => {
        const c = document.createElement("article");
        c.className = "post-card";

        const copy = document.createElement("div");
        copy.innerHTML = `
          <div class="post-user">
            <span class="mini-user">○</span>${esc(p.user)}
          </div>
          <p>${esc(p.text)}</p>
        `;

        const media = document.createElement("div");
        media.className = "play-tile";

        if (p.video) {
          const video = document.createElement("video");

          video.src = p.video;
          video.controls = true;
          video.playsInline = true;
          video.preload = "metadata";

          media.append(video);
        } else {
          media.textContent = "";
        }

        c.append(copy, media);
        return c;
      }),
    );

  draw();

  $("#post-form").addEventListener("submit", (e) => {
  e.preventDefault();

  const input = $("#post-input");
  const value = input.value.trim();

  if (!value) return;

  appData.posts.unshift({
    user: "MATEO",
    text: value,
    video: ""
  });

  draw();
  input.value = "";
});
}

$("#edit-profile").addEventListener("click", () => {
  const name = prompt("Nombre del perfil:", $("#profile-name").textContent);
  if (name && name.trim())
    $("#profile-name").textContent = name.trim().toUpperCase();
});
$("#upload-file").addEventListener(
  "change",
  (e) => ($("#upload-name").textContent = e.target.files[0]?.name || ""),
);
$("#upload-button").addEventListener("click", () =>
  alert(
    $("#upload-file").files.length
      ? "Archivo seleccionado. Para publicarlo hace falta almacenamiento en servidor."
      : "Selecciona primero una imagen o video.",
  ),
);
init();
