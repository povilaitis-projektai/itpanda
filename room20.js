(() => {
  const $ = (id) => document.getElementById(id),
    scene = $("scene"),
    sky = $("sky"),
    ctx = sky.getContext("2d");
  const zone = "Europe/Vilnius",
    motion = matchMedia("(prefers-reduced-motion: reduce)");
  const calendar = new Intl.DateTimeFormat("sv-SE", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const day = () => calendar.format(new Date());
  const say = (msg) => {
    $("voice").textContent = msg;
  };
  const seen = Number(preferences.get("lastVisit")),
    count =
      Number(preferences.get("visits")) + (Date.now() - seen > 1800000 ? 1 : 0);
  preferences.set("lastVisit", Date.now());
  preferences.set("visits", count);
  const hello =
    count === 100
      ? "🎂 Šimtą kartų užėjai! Pjaukiam tortą?"
      : local(new Date()).min >= 180 && local(new Date()).min < 240
        ? "A tu rytoj į darbą neini?"
        : !seen
          ? "Nu sveiks, užeik. Paspausk ką nors kambary!"
          : Date.now() - seen > 604800000
            ? "A kur dingęs buvai?"
            : "O, vėl tu. Kavos?";
  say(hello);
  let weather,
    kp = 0,
    rainUntil = 0,
    taps = 0,
    coffee = 0,
    view = -1;
  const condition = (c) =>
    c == null
      ? ""
      : c >= 95
        ? "Perkūnija"
        : c >= 85 || (c >= 71 && c <= 77)
          ? "Sninga"
          : c >= 51
            ? "Lyja"
            : c >= 45
              ? "Rūkas"
              : c === 3
                ? "Apsiniaukę"
                : c
                  ? "Debesuota"
                  : "Giedra";
  const degree = (n) => (n == null ? "–" : Math.round(n) + "°");
  const minutes = (s) => Number(s.slice(11, 13)) * 60 + Number(s.slice(14, 16));
  const api =
    "https://api.open-meteo.com/v1/forecast?latitude=54.6872&longitude=25.2797&current=temperature_2m,weather_code,snow_depth,cloud_cover,visibility,wind_speed_10m,wind_direction_10m,is_day,shortwave_radiation_instant,direct_radiation_instant&daily=sunrise,sunset,weather_code,temperature_2m_min,temperature_2m_max&timezone=Europe%2FVilnius&forecast_days=4";
  let cachedAt = 0;
  try {
    const cache = JSON.parse(preferences.get("weather19"));
    if (
      cache &&
      Date.now() - cache.saved < 3600000 &&
      cache.data.current.time.startsWith(day())
    ) {
      cachedAt = cache.saved;
      weather = cache.data;
      $("forecast").textContent =
        "Vilnius · " + degree(weather.current.temperature_2m) + "C ↗";
    }
  } catch {}
  let pending, weatherFailed = false;
  function refresh() {
    if (!pending)
      pending = fetchWeather().finally(() => {
        pending = null;
      });
    return pending;
  }
  async function fetchWeather() {
    weatherFailed = false;
    if (!weather && !sample) $("forecast").textContent = "Vilnius · ieškau orų…";
    try {
      let res = await fetch(api, { signal: AbortSignal.timeout(20000) });
      if (!res.ok) {
        res = await fetch(api.replace(",shortwave_radiation_instant,direct_radiation_instant",""),
          { signal: AbortSignal.timeout(10000) });
      }
      const data = await res.json();
      if (
        !res.ok ||
        !data.daily?.sunrise[0] ||
        data.current?.temperature_2m == null
      )
        throw Error();
      preferences.set("weather19", JSON.stringify({ saved: Date.now(), data }));
      cachedAt = Date.now();
      weather = data;
      const w = data.current;
      if (["Lyja", "Perkūnija"].includes(condition(w.weather_code)))
        rainUntil = Date.now() + 3600000;

    } catch {
      if (weather && Date.now() - cachedAt < 3600000) return;
      weather = null;
      weatherFailed = true;
    }
    update();
  }
  async function aurora() {
    try {
      const rows = await (
        await fetch(
          "https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json",
          { signal: AbortSignal.timeout(9000) },
        )
      ).json();
      kp = Number(rows.at(-1)[1]);
    } catch {
      kp = 0;
    }
  }
  const modal = $("details");
  function details(title, lines) {
    $("heading").textContent = title;
    $("rows").replaceChildren(
      ...lines.map((line) => {
        const p = document.createElement("p");
        p.textContent = line;
        return p;
      }),
    );
    $("credit").hidden = title !== "Vilniaus orai";
    modal.showModal();
  }
  function forecast() {
    if (!weather) {
      refresh().then(() => {
        if (modal.open && !$("credit").hidden) {
          if (weather) forecast();
          else
            details("Vilniaus orai", [
              "Orų gauti nepavyko. Užverk ir paspausk langą dar kartą.",
            ]);
        }
      });
      details("Vilniaus orai", ["Duomenų kol kas nėra. Bandau dar kartą."]);
      return;
    }
    const { current: w, daily: d } = weather;
    details("Vilniaus orai", [
      ...(sample ? ["Čia – dabartiniai Vilniaus orai. Piešinyje rodomas pasirinktas apšvietimo pavyzdys."] : []),
      w.time.replace("T", " · ") +
        " · " +
        condition(w.weather_code) +
        " " +
        degree(w.temperature_2m) +
        "C",
      "Sniego danga (modelis) " +
        (w.snow_depth == null ? "–" : Math.round(w.snow_depth * 100) + " cm") +
        " · Vėjas " +
        (w.wind_speed_10m == null ? "–" : Math.round(w.wind_speed_10m)) +
        " km/h",
      Number.isFinite(w.shortwave_radiation_instant)
        ? "Saulės spinduliuotė lauke · " + Math.round(w.shortwave_radiation_instant) + " W/m²" +
          (Number.isFinite(w.direct_radiation_instant) ? " (tiesioginė " + Math.round(w.direct_radiation_instant) + " W/m²)" : "")
        : "Dienos šviesa vertinama pagal saulės aukštį ir debesuotumą.",
      "Mėnulis · " +
        [
          "Jaunatis",
          "Jaunas mėnulis",
          "Priešpilnis",
          "Pilnėjantis",
          "Pilnatis",
          "Dylantis",
          "Delčia",
          "Senas mėnulis",
        ][
          Math.round(
            ((Date.now() - Date.UTC(2000, 0, 6, 18, 14)) /
              86400000 /
              29.53059) *
              8,
          ) % 8
        ],
      "Saulė " + d.sunrise[0].slice(11) + " – " + d.sunset[0].slice(11),
      ...d.time.map(
        (date, i) =>
          date.slice(5) +
          "   " +
          condition(d.weather_code[i]) +
          "   " +
          degree(d.temperature_2m_min[i]) +
          " / " +
          degree(d.temperature_2m_max[i]),
      ),
    ]);
  }
  $("forecast").onclick = forecast;
  function world() {
    const cities = {
      Vilnius: zone,
      Londonas: "Europe/London",
      Niujorkas: "America/New_York",
      Tokijas: "Asia/Tokyo",
      Sidnėjus: "Australia/Sydney",
    };
    details(
      "Pasaulio laikas",
      Object.entries(cities).map(
        ([name, timeZone]) =>
          name +
          "   " +
          new Date().toLocaleTimeString("lt-LT", {
            timeZone,
            hour: "2-digit",
            minute: "2-digit",
          }),
      ),
    );
  }
  $("clockButton").onclick = world;
  const remarks = [
    "Ššš… Čia maršrutizatorius mirksi. Aš miegu.",
    "Dantis jau valaus. Daba da akis reik atmerkt.",
    "Pirma kava man. Komps tegul palaukia.",
    "Va kur tas varžtuks! O aš po stalu ieškojau.",
    "Įkišau laidą iki galo. Nu va, ir internets atsirada.",
    "Palauk, da kąsnis. Su pilna burna telefonu nešnekėsiu.",
    "Paleisk pelę sekundėlei. Dviese rodyklės nenutempsma.",
    "Abu galus pažymėsiu. Rytoj da pats sau padėkosiu.",
    "Viskas, šiai dienai užteks.",
  ];
  function panda() {
    if (view === 3 && !lampsOn) return say('Šviesą įjunk, paskui pašnekėsma.');
    const w = tests[sample] || weather?.current || {},
      date = new Date(day()),
      weekday = date.getUTCDay();
    const jokes = [remarks[visible], replies[visible]];
    if (w.snow_depth > 0.3)
      jokes.push(
        "Nu pripustė… Dirbsma iš namų. Ai pala, aš i taip iš namų dirb.",
      );
    else if (w.temperature_2m > 25)
      jokes.push("Komps kaist, aš igi. Jungiam vėjelį.");
    else if (w.temperature_2m < 0)
      jokes.push("Už langa minusas. Arbata dar karšta?");
    else if (condition(w.weather_code) === "Lyja")
      jokes.push("Nu i lyj… Gerai, ka kompai po stogu.");
    if (weekday === 1) jokes.push("Pirmadienis. Da penkias minutes…");
    if (weekday === 5) jokes.push("Penktadienis! Baigiam biški anksčiau?");
    say(
      ++taps % 10 === 0
        ? "Nu ko tu čia badāis?"
        : jokes[(taps - 1) % jokes.length],
    );
  }
  function animate(node, frames, ms) {
    if (!motion.matches) node.animate(frames, { duration: ms });
  }
  function drink() {
    coffee++;
    say(
      coffee > 3
        ? "Nu užteks. Daba jau rankos greičiau už klaviatūrą dirb."
        : "☕ Šliurpt… Nu, daba galim dirbt.",
    );
    steamUntil = performance.now() / 1000 + 4;
    setTimeout(() => draw(performance.now() / 1000), 4050);
  }
  // Only the active room and its alternate light state are loaded.
  const art = $("art"), drawing = $("drawing"), dimmer = $("dimmer");
  let activeImage = "", panelKey = "", lampsOn = true, lampHint, prefetch;
  const repairPause = "Nu i kaip man daba tą varžtuką rast?";
  function light() {
    lampsOn = !lampsOn;
    illuminate();
    if (view === 3) {
      say(lampsOn ? "Nu va, daba matau. Ačiū!" : repairPause);
      if (talking) renderReply();
    }
  }
  function illuminate() {
    const [base,dark] = roomArtwork();
    const next = lampsOn || !dark ? base : dark;
    if (activeImage !== next) {
      activeImage = next;
      const frame = new Image();
      frame.alt = "";
      frame.fetchPriority = "high";
      frame.onload = () => {
        if (activeImage !== next) return;
        const old = drawing.lastElementChild;
        drawing.replaceChildren(frame);
        if (old && old.dataset.room === panelKey && !motion.matches) {
          drawing.prepend(old);
          const anim = frame.animate([{opacity:0},{opacity:1}], {duration:view===3?190:420, easing:"ease-out"});
          anim.onfinish = () => old.remove();
        }
        if (dark) {
          prefetch = new Image();
          prefetch.fetchPriority = "low";
          prefetch.src = "scenes/" + (lampsOn ? dark : base) + ".webp";
        }
      };
      frame.onerror = () => {
        if (activeImage !== next) return;
        activeImage = "";
        say("Piešinys neužsikrovė. Bandau dar kartą.");
      };
      frame.dataset.room = panelKey;
      frame.src = "scenes/" + next + ".webp";
    }
    const label = lampsOn ? "Išjungti šviesą" : "Įjungti šviesą";
    const target = scene.querySelector('[data-action="light"]');
    if (target) {
      target.setAttribute("aria-label", label);
      target.title = label;
    }
    if (lampHint) lampHint.textContent = label;
    scene.dataset.light = lampsOn ? "on" : "off";
    shade();
    art.setAttribute("aria-label", view === 3 && !lampsOn
      ? "Panda nuleido atsuktuvą ir laukia, kol vėl įjungsi lempą."
      : view === 0 && !night ? "Panda miega po antklode. Pro langą sklinda dienos šviesa."
      : panelKey === "sunnyRest" ? "Panda ilsisi ant sofos. Šalia stovi dubenėlis spragėsių."
      : artDescriptions[view]);
    const indoor = view===7 || panelKey==="rest" || night;
    const { level, sun } = lightField;
    const exposure = indoor ? 1 : lampsOn ? .86+.16*level : .69+.32*level;
    const saturation = indoor ? 1 : .79+.16*level+.08*sun;
    drawing.style.filter = "brightness("+exposure.toFixed(3)+") saturate("+saturation.toFixed(3)+")";
  }
  function roomArtwork() {
    if (view === 7) return ["server","server-off"];
    if (panelKey === "rest") return ["rest","rest-off"];
    if (view === 0) return night ? ["sleep","sleep-off"] : ["bed-day","bed-day-off"];
    if (view === 3) return night ? ["repair-night","pause-night"] : ["repair","workshop-day-off"];
    if (view === 6) {
      const desk = night ? "remote-night" : lightField.diffuse ? "desk-day-cloud" : "desk-day";
      return [desk, desk+"-off"];
    }
    const clouds = lightField.diffuse && (view === 1 || view === 2);
    return [panelKey + (night ? "-night" : clouds ? "-day-cloud" : "")];
  }
  function shade() {
    const c = dimmer.getContext("2d");
    c.clearRect(0,0,768,512);
    dimmer.style.opacity = "1";
    if (!glass || panelKey === "rest") return;
    if (night && lampsOn) return;
    if (night && panel.points.some(([name])=>name==="light")) return;
    const {level, sun} = lightField;
    const right = panelKey === "sleep";
    // Darken the room behind the window gradually, keeping window and lamp independent.
    const g = c.createLinearGradient(right?704:64,86,right?90:678,380);
    const shadeNear = night ? .67 : .17*(1-level);
    const shadeFar = night ? .84 : .035 + .34*(1-level);
    const strength = lampsOn ? .58 : 1;
    g.addColorStop(0, "rgba(22,39,68,"+shadeNear*strength+")");
    g.addColorStop(1, "rgba(7,22,49,"+shadeFar*strength+")");
    c.fillStyle = g;
    c.fillRect(0,0,768,512);
    if (!night && sun > 0) {
      const patch = c.createRadialGradient(right?641:108,134,0,right?641:108,134,472);
      patch.addColorStop(0,"rgba(255,235,180,"+.095*sun+")");
      patch.addColorStop(1,"rgba(255,235,180,0)");
      c.fillStyle=patch;
      c.fillRect(0,0,768,512);
    }
    c.globalCompositeOperation = "destination-out";
    c.fillStyle="black";
    c.fill(glass);
    const preserve = (x,y,radius,amount=1) => {
      const mask = c.createRadialGradient(x,y,0,x,y,radius);
      mask.addColorStop(0,"rgba(0,0,0,"+amount+")");
      mask.addColorStop(1,"rgba(0,0,0,0)");
      c.fillStyle=mask;
      c.fillRect(x-radius,y-radius,2*radius,2*radius);
    };
    for (const [action,x,y] of panel.points) {
      if (action==="light" && lampsOn) preserve(x,y,193);
      if (action==="ip" || action==="brew") preserve(x,y,127);
    }
    if (view===6) preserve(382,270,173,.76);
    c.globalCompositeOperation="source-over";
  }
  function tools() {
    document.querySelector(".net").scrollIntoView({ block: "center" });
    $("ip-show").focus({ preventScroll: true });
  }
  function ip() {
    tools();
    $("ip-show").click();
  }
  function bin() {
    say("A čia ko ieškai? Ištrintų atostogų?");
  }
  // Weather paths and clickable areas use one 768 × 512 coordinate system.
  const windows = {
  "rest": {
    "bounds": [
      621,
      0,
      768,
      159
    ],
    "glass": "M622 0H712V38L622 48Z M727 0H768V31L727 36Z M622 61L712 51V155Q687 150 622 159Z M727 49L768 45V146L727 155Z",
    "points": [
      [
        "forecast",
        671,
        84,
        40,
        40
      ],
      [
        "panda",
        425,
        151,
        212,
        169
      ],
      [
        "light",
        186,
        71,
        150,
        119
      ],
      [
        "tank",
        418,
        293,
        97,
        62
      ],
      [
        "album",
        51,
        192,
        87,
        68
      ]
    ]
  },
  "sleep": {
    "bounds": [
      548,
      0,
      768,
      230
    ],
    "glass": "M549 0H592V105L549 107Z M612 0H768V99L612 103Z M550 124L592 121V228H550Z M613 121L768 117V228H750V194Q743 185 738 195V228H694V194Q687 185 680 195V228H613Z",
    "points": [
      [
        "forecast",
        687,
        58,
        40,
        40
      ],
      [
        "panda",
        278,
        265,
        231,
        173
      ],
      [
        "ip",
        717,
        261,
        97,
        39
      ],
      [
        "light",
        23,
        363,
        46,
        87
      ]
    ]
  },
  "repair": {
    "bounds": [
      0,
      0,
      149,
      237
    ],
    "glass": "M0 0H21V25L0 23Z M40 0H149V46L40 31Z M0 40L21 43V114L0 128Z M40 47L149 63V144Q127 126 113 137Q100 124 90 132Q102 103 78 112Q52 100 56 127L40 118Z M142 225L149 198V237H114L119 213L124 231Z",
    "points": [
      [
        "forecast",
        98,
        83,
        44,
        40
      ],
      [
        "panda",
        327,
        172,
        221,
        202
      ],
      [
        "light",
        658,
        72,
        131,
        102
      ],
      [
        "tools",
        615,
        320,
        251,
        213
      ]
    ]
  },
  "remote": {
    "bounds": [
      0,
      0,
      265,
      223
    ],
    "glass": "M0 0H48V121Q17 117 28 154L0 173Z M76 6L179 25V219L109 216Q145 197 144 177Q122 145 87 142L76 127Z M198 29L264 42V223L198 220Z M198 0H264V25L198 12Z",
    "points": [
      [
        "forecast",
        130,
        80,
        40,
        40
      ],
      [
        "panda",
        411,
        163,
        195,
        152
      ],
      [
        "tools",
        376,
        327,
        218,
        122
      ],
      [
        "light",
        94,
        181,
        101,
        90
      ],
      [
        "album",
        710,
        197,
        107,
        74
      ],
      [
        "bin",
        718,
        327,
        94,
        69
      ]
    ]
  },
  "coffee": {
    "bounds": [
      21,
      0,
      299,
      264
    ],
    "glass": "M148 24L191 29V139L149 135V60L167 65Q172 41 149 31Z M202 33L241 38L235 45L253 40L274 49L271 38L298 46V80Q240 79 234 143L202 140Z M96 66Q127 77 103 104L95 120L121 102L134 66V132L91 126Z M89 144L135 148V224L119 208Q114 180 77 191Z M149 150L190 153V263H150Z M203 156L237 159Q253 189 280 185Q278 222 298 252V263H203Z",
    "points": [
      [
        "forecast",
        174,
        109,
        42,
        42
      ],
      [
        "panda",
        408,
        166,
        224,
        184
      ],
      [
        "drink",
        437,
        363,
        111,
        113
      ],
      [
        "brew",
        647,
        235,
        129,
        161
      ]
    ]
  },
  "morning": {
    "bounds": [
      128,
      1,
      297,
      284
    ],
    "glass": "M129 2L196 14V162L129 157Z M215 16L296 33V86Q250 136 295 167L215 163Z M129 176L196 181V283L129 285Z M216 182L296 187V280L216 282Z",
    "points": [
      [
        "forecast",
        163,
        114,
        42,
        42
      ],
      [
        "panda",
        451,
        169,
        221,
        203
      ],
      [
        "tap",
        667,
        328,
        104,
        121
      ]
    ]
  },
  "break": {
    "bounds": [
      0,
      0,
      275,
      261
    ],
    "glass": "M0 0H107V80L0 76Z M137 0H196L197 62L222 43L212 82L137 82Z M0 98L107 101V143Q83 142 59 169L56 141L32 168L0 137Z M137 102H211L207 144L237 130Q248 151 275 157Q271 210 284 232Q176 230 160 258H137Z",
    "points": [
      [
        "forecast",
        171,
        147,
        44,
        44
      ],
      [
        "panda",
        410,
        157,
        227,
        175
      ],
      [
        "drink",
        172,
        399,
        123,
        107
      ],
      [
        "sandwich",
        447,
        310,
        139,
        112
      ]
    ]
  },
  "call": {
    "bounds": [
      0,
      0,
      279,
      185
    ],
    "glass": "M0 0H9V84H0Z M29 0H116L153 8V101L138 104L154 127L119 132L113 76L29 83Z M170 14L276 31V86Q250 99 245 130L225 120L207 121L217 101L190 106L181 118L170 105Z M224 143L244 135L252 158L272 181L232 182Z",
    "points": [
      [
        "forecast",
        76,
        44,
        46,
        46
      ],
      [
        "panda",
        416,
        172,
        221,
        198
      ],
      [
        "ip",
        622,
        351,
        231,
        96
      ],
      [
        "tools",
        117,
        424,
        201,
        131
      ]
    ]
  },
  "sunnyRest": {
    "bounds": [
      0,
      0,
      159,
      223
    ],
    "glass": "M0 0H68V12L0 0Z M90 0H159V30L90 19Z M0 21L66 33V99Q42 105 40 127L65 118V138L0 134Z M90 37L159 48V84Q130 87 117 111L89 100Z M0 147L60 151Q40 171 47 200L65 180V222H0Z",
    "points": [
      [
        "forecast",
        41,
        66,
        42,
        42
      ],
      [
        "panda",
        389,
        139,
        212,
        169
      ],
      [
        "tank",
        684,
        447,
        156,
        96
      ],
      [
        "album",
        675,
        153,
        140,
        95
      ]
    ]
  },
  "server": {
    "points": [
      [
        "panda",
        365,
        179,
        229,
        199
      ],
      [
        "tools",
        72,
        274,
        134,
        321
      ],
      [
        "ip",
        688,
        383,
        115,
        171
      ],
      [
        "light",
        211,
        54,
        130,
        101
      ]
    ]
  }
};
  const labels = {
    forecast: "Langas – Vilniaus orai",
    panda: "Pakalbink Pandą",
    light: "Perjunk lempą",
    tools: "Atverk IT įrankius",
    ip: "Parodyk mano IP",
    drink: "Gurkštelk iš puodelio",
    tank: "Pultelis – akvariumas",
    album: "Lentyna – „Mazdos“ kolekcija",
    tap: "Atsuk čiaupą",
    brew: "Įjunk kavos aparatą",
    sandwich: "Paragauk sumuštinio",
    bin: "Pažiek į stalčių",
  };
  function guide(open) {
    $("guide").setAttribute("aria-expanded", String(open));
    $("guide").textContent = open ? "Paslėpt užuominas" : "Kur spaust?";
    $("manual").hidden = !open;
    scene.classList.toggle("guided", open);
  }
  $("guide").onclick = () => guide($("manual").hidden);
  $("hideGuide").onclick = () => {
    guide(false);
    $("guide").focus();
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !modal.open && !$("tank").open) guide(false);
  });
  const actions = {
    forecast,
    panda,
    light,
    tools,
    ip,
    drink,
    tank: openTank,
    bin,
    album: () =>
      window.open("https://kolekcija.povilaitis.lt/", "_blank", "noopener"),
    tap: () =>
      say("Užsuk vandenį, kol dantis valais. Aš i pats kartais pamiršt."),
    brew: () => say("Vienas trumpas, dvigubas. Cukraus? Da ko!"),
    sandwich: () => say("Pusę tau, pusę man. Tik virš klaviatūros netrupink."),
  };
  let panel,
    glass,
    steamUntil = 0;
  function layout() {
    view = visible;
    roomSound?.startScene(view);
    const sunny = view === 8 && !night && !controllerPreview;
    const key = sunny ? "sunnyRest" : scene.dataset.view;
    if (panel === windows[key]) return;
    const first = !panel;
    panelKey = key;
    panel = windows[key];
    lampsOn = !(first && preview !== null && query.get("lempa") === "0");
    lampHint = null;
    taps = 0;
    steamUntil = 0;
    if (!first || preview !== null) say(!lampsOn && view===3 ? repairPause : remarks[view]);
    scene.classList.remove("nap");
    sky.width = 768;
    sky.height = 512;
    sky.hidden = !panel.glass;
    glass = panel.glass ? new Path2D(panel.glass) : null;
    $("targets").style.cursor = "";
    $("targets").replaceChildren();
    $("mapText").replaceChildren();
    panel.points.forEach(([key, x, y, w, h], i) => {
      const label =
        sunny && key === "tank"
          ? "Spragėsių dubenėlis – akvariumas"
          : labels[key];
      const target = document.createElement("button");
      target.className = "spot";
      target.title = label;
      target.setAttribute("aria-label", label);
      target.dataset.pin = i + 1;
      target.dataset.action = key;

      Object.assign(target.style, {
        left: (x / sky.width) * 100 + "%",
        top: (y / sky.height) * 100 + "%",
        width: (w / sky.width) * 100 + "%",
        height: (h / sky.height) * 100 + "%",
      });
      target.onclick = actions[key];
      // The window marker is for keyboard access and guided exploration.
      // Pointer input for the actual panes uses the rendering path below.
      if (key === "forecast") {
        target.style.width = "26px";
        target.style.height = "26px";
      }
      $("targets").append(target);
      const hint = document.createElement("button");
      if (key === "light") lampHint = hint;
      hint.dataset.pin = i + 1;
      hint.textContent = label;
      hint.onclick = () => target.click();
      $("mapText").append(hint);
    });
    if (!lampHint) {
      lampHint = document.createElement("button");
      lampHint.dataset.pin = "☼";
      lampHint.onclick = light;
      $("mapText").append(lampHint);
    }
    illuminate();
    if (talking) renderReply();
    draw(performance.now() / 1000);
  }
  function onGlass(event) {
    if (!glass || event.target !== $("targets")) return false;
    const rect = sky.getBoundingClientRect();
    const x =
      ((event.clientX - rect.left) * sky.width) / rect.width;
    const y =
      ((event.clientY - rect.top) * sky.height) / rect.height;
    return ctx.isPointInPath(glass, x, y);
  }
  $("targets").addEventListener("pointermove", (e) => {
    $("targets").style.cursor = onGlass(e) ? "pointer" : "";
  });
  $("targets").addEventListener("click", (e) => {
    if (onGlass(e)) forecast();
  });
  new MutationObserver(layout).observe(scene, {
    attributes: true,
    attributeFilter: ["data-view"],
  });

  const holidays = {
    "02-16": "🇱🇹 Vasario 16-oji",
    "03-11": "🇱🇹 Kovo 11-oji",
    "06-24": "🌿 Joninės",
    "09-01": "📚 Rugsėjo 1-oji",
    "10-31": "🎃 Helovinas",
    "12-31": "🎉 Naujųjų išvakarės",
    "01-01": "🎆 Su Naujais!",
  };
  function easter(y) {
    const a = y % 19,
      b = Math.floor(y / 100),
      c = y % 100;
    const h =
      (19 * a +
        b -
        Math.floor(b / 4) -
        Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) +
        15) %
      30;
    const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
    return Date.UTC(
      y,
      2,
      22 + h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451),
    );
  }
  // Brightness is an illustration control, not a lux estimate.
  const clamp = x => Math.min(1, Math.max(0, x));
  const tests = {
    saule: { cloud_cover: 4, visibility: 30000, weather_code: 0,
      shortwave_radiation_instant: 780, direct_radiation_instant: 640 },
    debesys: { cloud_cover: 99, visibility: 14000, weather_code: 3,
      shortwave_radiation_instant: 125, direct_radiation_instant: 0 },
    lietus: { cloud_cover: 100, visibility: 3600, weather_code: 63,
      shortwave_radiation_instant: 42, direct_radiation_instant: 0 },
    naktis: { cloud_cover: 20, visibility: 25000, weather_code: 0,
      shortwave_radiation_instant: 0, direct_radiation_instant: 0 }
  };
  // Approximate solar noon and daylight length for Vilnius when offline.
  function sunTimes(date) {
    const dayOfYear = 1 + (Date.parse(date) - Date.parse(date.slice(0,4)+"-01-01")) / 86400000;
    const r = Math.PI / 180, lat = 54.6872*r;
    const declination = 23.44*r * Math.sin((dayOfYear - 81)*2*Math.PI/365.25);
    const arc = Math.acos((Math.sin(-.833*r) - Math.sin(lat)*Math.sin(declination)) /
      (Math.cos(lat)*Math.cos(declination))) / r;
    const angle = 2*Math.PI*(dayOfYear - 81)/364;
    const shift = 9.87*Math.sin(2*angle) - 7.53*Math.cos(angle) - 1.5*Math.sin(angle);
    const offset = local(new Date(date + "T12:00:00Z")).min - 720;
    const noon = 720 + offset - 4*25.2797 - shift;
    return [Math.round(noon-4*arc),Math.round(noon+4*arc)];
  }
  function daylight(w, time, sunrise, sunset, cloudiness, haze, conditions, cover) {
    if (time < sunrise || time >= sunset) return {level:0, sun:0, diffuse:false};
    const hours = (sunset-sunrise)/60;
    const arc = Math.sin(Math.PI*(time-sunrise)/(sunset-sunrise));
    const elevation = arc * (.2 + .8*clamp((hours-7)/10));
    const wet = ["Lyja","Sninga","Perkūnija"].includes(conditions);
    const obscured = Math.max(cloudiness, wet ? .92 : 0, conditions === "Rūkas" ? .97 : 0);
    const clearSky = 860 * elevation;
    const fallback = clearSky * (1-.81*obscured**2) * (1-.45*haze);
    const flux = Number.isFinite(w.shortwave_radiation_instant)
      ? Math.max(0,w.shortwave_radiation_instant) : fallback;
    const beam = Number.isFinite(w.direct_radiation_instant)
      ? w.direct_radiation_instant : flux * (1-obscured);
    const sun = clamp(beam/440) * (1-.5*haze);
    const snowBounce = Math.min(cover/12,1) * .045;
    // Compress the large outdoor range like an adaptive exposure. The sky
    // provides soft light even if direct solar radiation is exactly zero.
    const soft = Math.log1p(flux/25) / Math.log1p(800/25);
    const level = clamp(.09 + .24*Math.sqrt(arc) + .61*soft + .08*sun
      + snowBounce*arc - .055*haze - (wet ? .04 : 0));
    return { level, sun, diffuse: wet || beam < 22 || (obscured>.84 && sun<.16) };
  }
  let lightField, sample;
  let season, now, rise, set, night, snow, wind, cloud, kind, fog, celebrate;
  function update() {
    const date=day(), month=+date.slice(5,7);
    sample = preview !== null && Object.hasOwn(tests, query.get("metas"))
      ? query.get("metas") : null;
    const fresh = weather && Date.now()-cachedAt < 3600000;
    const w=sample ? tests[sample] : fresh ? weather.current : {};
    const d=weather?.daily;
    const i=d?.time?.indexOf(date) ?? -1;
    season = sample && sample !== "naktis" ? 2 : Math.floor((month % 12) / 3);
    now = sample ? (sample==="naktis" ? 60 : 810) : local(new Date()).min;
    [rise,set] = sample ? [285,1320] : i>=0 && d.sunrise[i] && d.sunset[i]
      ? [minutes(d.sunrise[i]),minutes(d.sunset[i])] : sunTimes(date);
    night = now < rise || now >= set;
    snow = Math.max(0,Math.round((w.snow_depth || 0) * 100));
    cloud = clamp((w.cloud_cover ?? 40) / 100);
    kind = condition(w.weather_code);
    fog = w.visibility == null ? 0 : clamp(1 - w.visibility / 6000);
    lightField = daylight(w,now,rise,set,cloud,fog,kind,snow);
    wind =
      -Math.sin(((w.wind_direction_10m || 0) * Math.PI) / 180) *
      Math.min(3, (w.wind_speed_10m || 0) / 12);

    const forecastLabel = sample ? "Vilniaus orai dabar ↗" : fresh
      ? "Vilnius · " + degree(w.temperature_2m) + "C · " + condition(w.weather_code) + " ↗"
      : weatherFailed ? "Vilnius · orai nepasiekiami" : "Vilnius · ieškau orų…";
    if ($("forecast").textContent !== forecastLabel) $("forecast").textContent = forecastLabel;
    const key = date.slice(5),
      until = (easter(+date.slice(0, 4)) - Date.parse(date)) / 86400000;
    celebrate = !sample && key === "01-01" && now < 10;
    scene.classList.toggle(
      "blue",
      !sample && new Date(date).getUTCDay() === 5 && date.endsWith("-13"),
    );
    scene.classList.toggle("flip", !sample && key === "04-01");
    $("holiday").textContent = sample ? "" :
      holidays[key] ||
      (until === 47
        ? "🥞 Užgavėnės"
        : until === 0
          ? "🥚 Velykos"
          : month === 12
            ? "🎄 Kalėdų laukiam"
            : "");
    layout();
    illuminate();
    draw(performance.now() / 1000);
  }
  // The glass carries light and particles only. The landscape, branches and
  // architectural details all come from the same artwork as the room.
  function glow(c, x, y, r, color) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "transparent");
    c.fillStyle = g;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  function fillGlass(t) {
    const [x, y, right, bottom] = panel.bounds;
    const width = right - x,
      height = bottom - y;
    const darkArt = night || panel === windows.rest;
    const dusk = Math.min(Math.abs(now - rise), Math.abs(now - set)) < 40;
    const rain = kind === "Lyja" || kind === "Perkūnija";
    const snowfall = kind === "Sninga";
    const haze = Math.min(
      0.68,
      Math.max(fog * 0.78, kind === "Rūkas" ? 0.55 : 0),
    );
    const color = ctx.createLinearGradient(x, y, x, bottom);
    if (dusk && !darkArt) {
      color.addColorStop(0, "#a9629940");
      color.addColorStop(1, "#ffb25d55");
    } else {
      color.addColorStop(
        0,
        darkArt
          ? "#08172c10"
          : ["#89bcf74d", "#ffcbdd21", "#64b7e919", "#ba633033"][season],
      );
      color.addColorStop(
        1,
        darkArt
          ? "#0c133521"
          : ["#c1d9ff44", "#e8f9b329", "#faff9a26", "#eb831952"][season],
      );
    }
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);
    const cloudiness = Math.max(cloud, rain || snowfall ? 0.82 : 0);
    ctx.fillStyle = night || darkArt ? "#131c37" : "#576b86";
    ctx.globalAlpha = cloudiness * (darkArt ? 0.34 : 0.29);
    ctx.fillRect(x, y, width, height);
    ctx.globalAlpha = 1;
    if (night && kp >= 7 && cloud < 0.35) {
      for (let i = 0; i < width; i++)
        glow(
          ctx,
          x + i,
          y + height * (0.25 + 0.12 * Math.sin(i / 50 + t * 0.15)),
          19,
          "rgba(75,255,190,.012)",
        );
    }
    if (!darkArt && lightField.sun > .08) {
      glow(
        ctx,
        x + width * ((now - rise) / (set - rise)),
        y + height * 0.34,
        90,
        "rgba(255,235,166," + .34*lightField.sun + ")",
      );
      if (Date.now() < rainUntil && !rain) {
        const arc = ctx.createRadialGradient(
          x + width * 0.7,
          bottom,
          0,
          x + width * 0.7,
          bottom,
          height,
        );
        for (const [at, col] of [
          [0, "transparent"],
          [0.56, "transparent"],
          [0.59, "#949cff52"],
          [0.62, "#57efa16a"],
          [0.65, "#ffe79273"],
          [0.68, "#ff95755e"],
          [0.71, "transparent"],
        ])
          arc.addColorStop(at, col);
        ctx.fillStyle = arc;
        ctx.fillRect(x, y, width, height);
      }
    }
    if (haze) {
      ctx.fillStyle = night ? "#8297b6" : "#f1f3f6";
      ctx.globalAlpha = haze;
      ctx.fillRect(x, y, width, height);
      ctx.globalAlpha = 1;
    }
    if (snow > 0) {
      // Thin, uneven frost gathers at the foot of the actual panes.
      const level = Math.min(1, Math.sqrt(snow / 38));
      const frost = ctx.createLinearGradient(
        x,
        bottom - height * 0.6,
        x,
        bottom,
      );
      frost.addColorStop(0, "rgba(181,216,255,0)");
      frost.addColorStop(0.8, "rgba(201,226,255," + 0.48 * level + ")");
      frost.addColorStop(1, "rgba(248,251,255," + 0.92 * level + ")");
      ctx.fillStyle = frost;
      ctx.fillRect(x, y, width, height);
      for (let i = 0; i < width; i++) {
        const h =
          level *
          (5 + 3 * Math.sin(i * 0.07) + 2 * Math.cos(i * 0.19) + 2 * random(i));
        ctx.fillStyle = "rgba(237,247,255," + 0.54 * level + ")";
        ctx.fillRect(x + i, bottom - h, 1, h);
      }
    }
    if (
      !night &&
      !motion.matches &&
      view === 6 &&
      cloud < 0.65 &&
      !rain &&
      !snowfall &&
      t % 120 < 17
    ) {
      // A distant side profile facing its direction of travel, through the upper glass.
      ctx.save();
      ctx.translate(x - 28 + (t % 120) * 17, y + 61 - (t % 120) * 1.3);
      ctx.fillStyle = "#4842549c";
      ctx.fill(
        new Path2D(
          "M0 0L-3 -5L-1 -5L3 -1L10 -1L7 -5L9 -5L15 -1L20 -1Q23 -1 24 1Q21 2 15 2L8 5L6 5L10 2L2 1Z",
        ),
      );
      ctx.restore();
    }
    if (celebrate)
      for (let i = 0; i < 44; i++) {
        const radius = (t % 2) * 34;
        glow(
          ctx,
          x + width * 0.5 + Math.cos(i * 7) * radius,
          y + height * 0.35 + Math.sin(i * 7) * radius,
          3,
          ["#ff967d", "#fff482", "#8efeff"][i % 3],
        );
      }
    if (snowfall || rain || (season === 3 && !night)) {
      const count = Math.floor(
        (width * height) / (rain ? 360 : snowfall ? 600 : 6300),
      );
      const drift = wind * (rain ? 0.22 : 0.47);
      ctx.lineCap = "round";
      for (let i = 0; i < count; i++) {
        const z = random(i + 7);
        const speed = rain ? 310 + z * 250 : (snowfall ? 26 : 19) * (1 + z);
        const span = height + 36;
        const dy = ((random(3 * i) * span + t * speed) % span) - 18;
        const sway = rain ? 0 : Math.sin(i + t * (0.56 + z)) * 7;
        const dx =
          wrap(
            random(2 * i + 1) * (width + 36) + drift * dy + sway,
            width + 36,
          ) - 18;
        const px = x + dx,
          py = y + dy;
        if (rain) {
          ctx.strokeStyle = "rgba(235,246,255," + (0.21 + z * 0.44) + ")";
          ctx.lineWidth = 0.55 + z;
          const length = 6 + z * 10;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + length * drift, py + length);
          ctx.stroke();
        } else if (snowfall) {
          const r = 0.7 + z * z * 2.85;
          glow(ctx, px, py, r * 2, "#deefffeb");
          ctx.beginPath();
          ctx.arc(px, py, r * 0.69, 0, Math.PI * 2);
          ctx.fillStyle = "#fff";
          ctx.fill();
        } else {
          ctx.fillStyle = i % 2 ? "#ce6928ba" : "#eaa63eca";
          ctx.beginPath();
          ctx.ellipse(px, py, 1 + z, 4, i + t * 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    if (rain) {
      for (let i = 0; i < Math.floor(width / 6); i++) {
        const px = x + width * random(i + 32);
        const cycle = wrap(t * (0.04 + random(i) * 0.07) + random(i + 83), 1);
        const py = y + height * wrap(random(i + 7) + cycle ** 4, 1);
        const r = 0.65 + 1.6 * random(i + 12);
        ctx.fillStyle = "#15346236";
        ctx.beginPath();
        ctx.ellipse(px, py, r, r * 1.36, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#ffffffb0";
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.arc(px, py, r, 0.25, 2.1);
        ctx.stroke();
      }
      if (kind === "Perkūnija" && t % 19 < 0.42 && !motion.matches) {
        ctx.fillStyle =
          "rgba(227,235,255," + 0.58 * Math.exp(-8 * (t % 19)) + ")";
        ctx.fillRect(x, y, width, height);
      }
    }
  }
  function random(seed) {
    const n = Math.sin(seed * 383.1 + 83.9) * 43758.5453;
    return n - Math.floor(n);
  }
  function wrap(v, size) {
    return ((v % size) + size) % size;
  }
  function draw(time) {
    if (!glass) return;
    const t = motion.matches ? 38 : time;
    ctx.clearRect(0, 0, sky.width, sky.height);
    ctx.save();

    ctx.save();
    if (view === 0 && night) {
      // Softly temper the bedroom's blue rim light without dimming the moon or the router.
      ctx.save();
      ctx.fillStyle = "#030e22b8";
      ctx.filter = "blur(2px)";
      ctx.fill(new Path2D("M540 0H551V229H540Z M589 0H614V229H589Z M550 104L768 97V121L550 126Z M546 224H680V236H546Z M693 225H736V236H693Z M751 225H768V236H751Z M547 267H663V279H547Z"));
      ctx.restore();
    }
    ctx.clip(glass);
    fillGlass(t);
    // Feather toward the painted bevels without bleeding beyond a single pane.
    ctx.globalCompositeOperation = "destination-out";
    ctx.strokeStyle = "rgba(0,0,0,.18)";
    ctx.lineJoin = "round";
    for (const width of [12, 7, 4, 2]) {
      ctx.lineWidth = width;
      ctx.stroke(glass);
    }
    ctx.restore();
    for (const [action, x, y] of panel.points) {
      if (action === "drink" && time < steamUntil && !motion.matches) {
        ctx.lineWidth = 4;
        ctx.lineCap = "round";
        for (let j = 0; j < 3; j++) {
          const u = (t * 0.48 + j / 3) % 1;
          ctx.strokeStyle =
            "rgba(255,251,239," + 0.63 * Math.sin(u * Math.PI) + ")";
          ctx.beginPath();
          for (let k = 0; k < 40; k++)
            ctx.lineTo(
              x + Math.sin(t * 3 + k * 0.11 + j) * 6 + (j - 1) * 11,
              y - 42 - u * 56 - k,
            );
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }
  function movingWeather() {
    return (
      kind === "Lyja" ||
      kind === "Perkūnija" ||
      kind === "Sninga" ||
      (season === 3 && !night) ||
      (view === 6 && !night && cloud < 0.65) ||
      (night && kp >= 7 && cloud < 0.35) ||
      celebrate
    );
  }
  let lastFrame = 0;
  function frame(ms) {
    if (ms - lastFrame > (motion.matches ? 1000 : 42)) {
      if ($("tank").open) drawTank(ms / 1000);
      else if (
        glass &&
        !motion.matches &&
        (movingWeather() || ms / 1000 < steamUntil + 0.2)
      )
        draw(ms / 1000);
      lastFrame = ms;
    }
    requestAnimationFrame(frame);
  }

  let roomSound = null;
  let soundWanted = false;

  function makeRoomSound(context) {
    const output = context.createGain();
    output.gain.value = 0.45;
    output.connect(context.destination);

    const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

    let current = null;
    let active = true;
    const jitter = (min, max) => min + Math.random() * (max - min);

    function startScene(sceneIndex) {
      if (!active || current?.index === sceneIndex) return;
      if (current) retire(current);
      const bus = context.createGain();
      bus.gain.setValueAtTime(0, context.currentTime);
      bus.gain.linearRampToValueAtTime(1, context.currentTime + 0.2);
      bus.connect(output);
      const sceneAudio = { index: sceneIndex, bus, loops: [], timer: null };
      current = sceneAudio;
      let start = context.currentTime + 0.03;

      function play(source, destination, duration) {
        source.connect(destination);
        source.start(start);
        if (duration) source.stop(start + duration);
        else sceneAudio.loops.push(source);
        return source;
      }

      function envelope(duration, volume, attack) {
        const gain = context.createGain();
        gain.connect(bus);
        if (!duration) {
          gain.gain.value = volume;
          return gain;
        }
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(volume, start + duration * attack);
        gain.gain.linearRampToValueAtTime(0, start + duration);
        return gain;
      }

      function tone(frequency, end, duration, volume, type = "sine", attack = 0.08) {
        const gain = envelope(duration, volume, attack);
        const osc = context.createOscillator();
        osc.type = type;
        osc.frequency.setValueAtTime(frequency, start);
        if (duration) osc.frequency.exponentialRampToValueAtTime(end, start + duration);
        play(osc, gain, duration);
      }

      function air(frequency, width, duration, volume, attack = 0.16, end = frequency) {
        const gain = envelope(duration, volume, attack);
        const filter = context.createBiquadFilter();
        filter.type = "bandpass";
        filter.Q.value = width;
        filter.frequency.setValueAtTime(frequency, start);
        if (duration) filter.frequency.exponentialRampToValueAtTime(end, start + duration);
        filter.connect(gain);
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.loop = !duration || duration > buffer.duration;
        play(source, filter, duration);
      }

      function after(delay, action) {
        start += delay;
        action();
        start -= delay;
      }

      function ceramic() {
        tone(1480, 1440, 0.19, 0.05);
        tone(2081, 2020, 0.13, 0.026);
        air(2300, 0.8, 0.022, 0.105);
      }

      function click(weight = 1) {
        air(1100, 0.9, 0.045, 0.19 * weight, 0.06, 470);
        tone(426, 190, 0.036, 0.044 * weight, "triangle");
      }

      function repeat(first, min, max, action) {
        function schedule(delay) {
          sceneAudio.timer = setTimeout(() => {
            if (current !== sceneAudio || !active) return;
            start = context.currentTime + 0.025;
            action();
            schedule(jitter(min, max));
          }, delay * 1000);
        }
        schedule(first);
      }

      switch (sceneIndex) {
        case 0: { // Miega
          let breaths = 0;
          repeat(0.06, 3.8, 4.7, () => {
            const snore = ++breaths % 6 === 4;
            air(620, 0.75, 1.15, 0.15, 0.44, 830);
            after(1.33, () => air(780, 0.8, 1.55, 0.105, 0.35, 510));
            if (snore) {
              after(0.52, () => {
                tone(87, 67, 0.71, 0.088, "triangle", 0.39);
                tone(133, 101, 0.56, 0.03, "sawtooth", 0.29);
                air(360, 1.65, 0.69, 0.143, 0.43, 230);
              });
            }
          });
          break;
        }
        case 1: // Keliasi
          repeat(0.12, 8, 14, () => {
            air(2450, 0.8, 2.4, 0.14, 0.13, 1670);
            for (let i = 0; i < 5; i++) {
              after(0.13 + i * 0.28, () => tone(jitter(480, 950), 400, 0.075, 0.028));
            }
            after(2.42, () => click(0.55));
          });
          break;
        case 2: // Kava
          repeat(0.11, 9, 16, () => {
            air(1250, 1.1, 1.8, 0.17, 0.34, 610);
            for (let i = 0; i < 7; i++) {
              after(i * 0.23, () => tone(jitter(380, 660), 710, 0.075, 0.042, "sine", 0.36));
            }
            after(2, ceramic);
          });
          break;
        case 3: // Tvarko kompus
          tone(109, 109, 0, 0.023, "triangle");
          repeat(0.08, 5, 11, () => {
            for (let i = 0; i < 3; i++) {
              after(i * 0.22, () => {
                click();
                tone(jitter(1150, 1530), 970, 0.11, 0.038, "triangle");
              });
            }
          });
          break;
        case 4: // Iškvietimas
          repeat(0.1, 7, 12, () => {
            for (let i = 0; i < 3; i++) {
              after(i * 0.36, () => {
                air(350, 0.8, 0.2, 0.32, 0.12, 155);
                tone(111, 58, 0.13, 0.055, "triangle");
              });
            }
            after(1.3, () => click(1.25));
          });
          break;
        case 5: // Pietauja
          repeat(0.1, 8, 15, () => {
            air(1540, 0.84, 0.33, 0.135, 0.27, 530);
            after(0.38, () => air(1010, 0.8, 0.18, 0.135, 0.33, 780));
            after(0.95, ceramic);
          });
          break;
        case 6: // Dirba nuotoliu
          repeat(0.13, 4, 9, () => {
            const keys = Math.floor(jitter(4, 9));
            for (let i = 0; i < keys; i++) after(i * 0.11 + jitter(0, 0.036), () => click(0.66));
            after(keys * 0.12 + 0.25, () => click(0.37));
          });
          break;
        case 7: // Serverinė
          tone(60, 60, 0, 0.13, "triangle");
          tone(117, 117, 0, 0.065);
          tone(119, 119, 0, 0.051);
          air(310, 0.85, 0, 0.075);
          repeat(2.4, 11, 20, () => {
            tone(1220, 1220, 0.085, 0.065);
            after(0.135, () => tone(1520, 1520, 0.075, 0.05));
          });
          break;
        case 8: // Ilsisi
          repeat(0.12, 5, 12, () => {
            click(0.55);
            after(0.17, () => click(0.48));
            after(0.49, () => tone(523, 523, 0.15, 0.054, "triangle"));
            after(0.63, () => tone(659, 659, 0.2, 0.045, "triangle"));
            after(0.78, () => tone(784, 784, 0.28, 0.037, "triangle"));
          });
          break;
      }
    }

    function retire(sceneAudio) {
      clearTimeout(sceneAudio.timer);
      const now = context.currentTime;
      sceneAudio.bus.gain.cancelScheduledValues(now);
      sceneAudio.bus.gain.setTargetAtTime(0, now, 0.045);
      for (const source of sceneAudio.loops) source.stop(now + 0.22);
      setTimeout(() => sceneAudio.bus.disconnect(), 230);
    }

    return {
      startScene,
      stop() {
        active = false;
        if (current) retire(current);
        setTimeout(() => { void context.close().catch(() => {}); }, 255);
      },
    };
  }

  async function radio() {
    const button = $("radio");
    soundWanted = !soundWanted;
    button.textContent = soundWanted ? "Išjungti garsą" : "Įjungti garsą";
    button.setAttribute("aria-pressed", String(soundWanted));
    if (!soundWanted) {
      roomSound?.stop();
      roomSound = null;
      say("Tylu. Net pelė nebekliksi.");
      return;
    }
    let sound;
    try {
      const Context = window.AudioContext || window.webkitAudioContext;
      const context = new Context();
      sound = makeRoomSound(context);
      roomSound = sound;
      await context.resume();
      if (roomSound !== sound) return;
      sound.startScene(view);
    } catch {
      if (sound && roomSound !== sound) return;
      sound?.stop();
      roomSound = null;
      soundWanted = false;
      button.textContent = "Įjungti garsą";
      button.setAttribute("aria-pressed", "false");
      say("Nepavyko įjungti garso.");
    }
  }
  let fed = -100;
  const tank = $("tank"),
    water = $("water").getContext("2d");
  function openTank() {
    tank.showModal();
    drawTank(performance.now() / 1000);
  }
  function feed() {
    const t = performance.now() / 1000;
    if (t - fed < 15) {
      $("fishReply").textContent = "Nu gana! Žuvys tuoj pro stiklą nebetilps.";
      return;
    }
    fed = t;
    $("fishReply").textContent = "Žuvytės pietauj. A tu jau valgei?";
    drawTank(t);
  }
  $("feed").onclick = openTank;
  $("meal").onclick = feed;
  $("water").onclick = feed;
  $("radio").onclick = radio;
  function drawTank(time) {
    const t = motion.matches ? 0 : time,
      c = water;
    const gradient = c.createLinearGradient(0, 0, 0, 360);
    gradient.addColorStop(0, "#61cfd0");
    gradient.addColorStop(0.24, "#1a8da4");
    gradient.addColorStop(1, "#092f4b");
    c.fillStyle = gradient;
    c.fillRect(0, 0, 720, 360);
    glow(c, 282, 0, 333, "#bcffeb70");
    for (let i = 0; i < 8; i++) {
      const x = i * 109 + 24 * Math.sin(t * 0.36 + i);
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x + 36, 0);
      c.lineTo(x - 70, 360);
      c.lineTo(x - 200, 360);
      c.fillStyle = "#befffa10";
      c.fill();
    }
    for (let i = 0; i < 36; i++) {
      const x = i % 2 ? random(i) * 162 : 720 - random(i) * 147;
      const h = 65 + random(i + 8) * 189,
        drift = 32 * Math.sin(i + 0.83 * t);
      c.beginPath();
      c.moveTo(x - 8, 360);
      c.quadraticCurveTo(x - 25, 360 - h * 0.6, x + drift, 360 - h);
      c.quadraticCurveTo(x + 21, 360 - h * 0.48, x + 8, 360);
      c.fillStyle = ["#15797a", "#248787", "#3cae96", "#13566a"][i % 4];
      c.fill();
    }
    for (let i = 0; i < 140; i++) {
      c.beginPath();
      c.ellipse(
        720 * random(i + 30),
        330 + random(i) * 36 + 13 * Math.sin(i),
        9 + 23 * random(i),
        13,
        0,
        0,
        7,
      );
      c.fillStyle = ["#174154", "#4b6269", "#2b4959", "#123344"][i % 4];
      c.fill();
    }
    for (let i = 0; i < 32; i++) {
      const y = 360 - wrap(i * 89 + t * (17 + random(i) * 32), 360);
      c.strokeStyle = "#c9ffff70";
      c.lineWidth = 1.5;
      c.beginPath();
      c.arc(
        ((i * 139) % 720) + 9 * Math.sin(t + y * 0.04),
        y,
        1 + random(i) * 6,
        0,
        7,
      );
      c.stroke();
    }
    const elapsed = time - fed;
    const eating = motion.matches
      ? 0
      : Math.min(1, elapsed, Math.max(0, 6 - elapsed));
    if (elapsed < 5 && !motion.matches)
      for (let i = 0; i < 14; i++) {
        c.fillStyle = "#ffe2a2";
        c.beginPath();
        c.arc(310 + random(i) * 105, elapsed * (21 + random(i) * 14), 3, 0, 7);
        c.fill();
      }
    for (let i = 0; i < 3; i++) {
      const u = t * (0.35 + 0.06 * i) + i * 2.7;
      const x = 360 + Math.sin(u) * 222,
        y = 102 + i * 70 + 12 * Math.sin(u * 3);
      const size = [1, 0.72, 0.56][i],
        direction = Math.tanh(9 * Math.cos(u));
      c.save();
      c.translate(
        x + (295 + 71 * i - x) * eating,
        y + (55 + 18 * elapsed + i * 32 - y) * eating,
      );
      c.scale(size * direction, size);
      c.rotate(0.09 * Math.sin(t * 3 + i));
      c.fillStyle = ["#ea5722", "#136d91", "#f1ae28"][i];
      c.save();
      c.translate(-45, 0);
      c.scale(1 + 0.18 * Math.cos(t * 7), 1);
      c.fill(new Path2D("M8 0 Q-8 -21 -52 -35 Q-35 3 -54 34 Q-12 21 8 0"));
      c.restore();
      c.fill(new Path2D("M-33 -12Q-33 -60 24 -28L20 -11Z"));
      const body = c.createLinearGradient(0, -32, 0, 32);
      body.addColorStop(0, ["#f86825", "#259cca", "#e59518"][i]);
      body.addColorStop(0.68, ["#ffb22f", "#60e2ec", "#ffcf4c"][i]);
      body.addColorStop(1, "#fff5cd");
      c.fillStyle = body;
      c.beginPath();
      c.ellipse(0, 0, 54, 31, 0, 0, 7);
      c.fill();
      c.save();
      c.clip();
      c.lineWidth = 11;
      c.strokeStyle = "#fff9";
      for (const stripe of [-32, 8]) {
        c.beginPath();
        c.moveTo(stripe, -34);
        c.quadraticCurveTo(stripe - 14, 0, stripe, 36);
        c.stroke();
      }
      c.restore();
      c.fillStyle = "#fff";
      c.beginPath();
      c.arc(30, -5, 10, 0, 7);
      c.fill();
      c.fillStyle = "#162937";
      c.beginPath();
      c.arc(32, -5, 7, 0, 7);
      c.fill();
      c.fillStyle = "#fff";
      c.beginPath();
      c.arc(34, -8, 2, 0, 7);
      c.fill();
      c.restore();
    }
  }

  let keys = "",
    idle;
  function reset() {
    clearTimeout(idle);
    idle = setTimeout(() => {
      say("👀 A tu da čia?");
      animate(
        $("frame"),
        { transform: ["scale(1.012)", "scale(1.1)", "scale(1.012)"] },
        2500,
      );
    }, 90000);
  }
  document.addEventListener("pointerdown", reset);
  document.addEventListener("keydown", (e) => {
    reset();
    keys = (keys + e.key.toUpperCase()).slice(-5);
    if (keys === "PANDA") {
      say("🐼 Slaptas pandų šokis!");
      animate(
        $("frame"),
        {
          transform: [
            "scale(1.1)",
            "scale(1.2) rotate(6deg)",
            "scale(1.2) rotate(-6deg)",
            "scale(1.1)",
          ],
        },
        1600,
      );
    }
  });
  function surprise() {
    if (document.hidden || modal.open || tank.open) return;
    if (lampsOn && (view === 6 || view === 3)) {
      const cat = Math.random() < 0.5;
      scene.classList.toggle("nap", !cat);

      say(
        cat
          ? "Katins laidą ištraukė. Nu va, i vėl interneto nėr."
          : "Tik akims leidau pailsėt…",
      );
      setTimeout(() => {
        scene.classList.remove("nap");
      }, 7000);
    }
  }
  for (const id of ["live", "next", "steps"]) {
    $(id).addEventListener("click", () => {
      if (id === "live" && query.has("metas")) { query.delete("metas"); render(); update(); }
      if (query.has("scena") || id === "live") {
        query.delete("scena");
        query.delete("lempa");
        if (location.protocol.startsWith("http")) history.replaceState(null, "", location.pathname + (query.size ? "?" + query : ""));
      }
      layout();
    });
  }
  update();
  refresh();
  aurora();
  reset();
  requestAnimationFrame(frame);
  setInterval(refresh, 900000);
  setInterval(aurora, 3600000);
  setInterval(update, 10000);
  setInterval(surprise, 130000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) update();
  });
})();
