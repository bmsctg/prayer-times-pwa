// ── Prayer Times PWA Engine & Push Notification Manager ──────────────────────

// Production VAPID Public Key for Web Push Subscriptions
const VAPID_PUBLIC_KEY = 'BP1Da-UxqCrFMGH55kSRD1qea2ONl8xQNYcFM9g4zPPIm1VNn41EQM-N5lqqLlBXU-c0H_Mm4vfoUA0qYkqb9OU';
// Cloudflare Worker backend URL (Optional: replace when worker is deployed to CF)
let WORKER_URL = 'https://prayer-times-push.bms.workers.dev';

// DOM Elements
const prayerList = document.getElementById('prayer-times');
const placeSelect = document.getElementById('place-select');
const sourceSelect = document.getElementById('source-select');
const gpsBtn = document.getElementById('gps-btn');
const dateEl = document.getElementById('date-today');
const hijriEl = document.getElementById('hijri-date');
const qiblaTextEl = document.getElementById('qibla-text');
const qiblaDegreesEl = document.getElementById('qibla-degrees');
const compassNeedle = document.getElementById('compass-needle');
const prevDayBtn = document.getElementById('prev-day-btn');
const nextDayBtn = document.getElementById('next-day-btn');
const todayBtn = document.getElementById('today-btn');

const notifyCheck = document.getElementById('notify-check');
const notifyStatus = document.getElementById('notify-status');
const testNotifyBtn = document.getElementById('test-notify-btn');

const themeToggleBtn = document.getElementById('theme-toggle-btn');
const audioToggleBtn = document.getElementById('audio-toggle-btn');
const audioIconOn = document.getElementById('audio-icon-on');
const audioIconOff = document.getElementById('audio-icon-off');
const helpModalBtn = document.getElementById('help-modal-btn');
const helpModal = document.getElementById('help-modal');
const closeHelpModalBtn = document.getElementById('close-help-modal-btn');

// Application State
let dayOffset = 0;
let ifisCache = null;
let ifisLastRefresh = 0;
const IFIS_REFRESH_MS = 10 * 60 * 1000;
let loadToken = 0;
let bannerToken = 0;
let currentDayKey = null;
let notifyInterval = null;
let bannerInterval = null;
let todayTimings = null;
let notifiedKeys = {};
let isAudioEnabled = localStorage.getItem('prayer-audio') !== 'off';

const PRAYERS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
const PRAYER_ICONS = {
  Fajr: '🌅',
  Dhuhr: '☀️',
  Asr: '🌇',
  Maghrib: '🌆',
  Isha: '🌙'
};
const DISPLAY_ITEMS = [
  { key: 'Fajr', name: 'Fajr', icon: '🌅', isPrayer: true },
  { key: 'Dhuhr', name: 'Dhuhr', icon: '☀️', isPrayer: true },
  { key: 'Asr', name: 'Asr', icon: '🌇', isPrayer: true },
  { key: 'Maghrib', name: 'Maghrib', icon: '🌆', isPrayer: true },
  { key: 'Isha', name: 'Isha', icon: '🌙', isPrayer: true }
];
const KAABA_LAT = 21.4225;
const KAABA_LON = 39.8262;

// Expanded Swedish Cities
const PLACES = {
  stockholm: {
    name: 'Stockholm',
    city: 'Stockholm',
    country: 'Sweden',
    lat: 59.3293,
    lon: 18.0686,
    useCoords: false,
    ifisCity: 'Stockholm'
  },
  gothenburg: {
    name: 'Gothenburg',
    city: 'Gothenburg',
    country: 'Sweden',
    lat: 57.7089,
    lon: 11.9746,
    useCoords: false,
    ifisCity: 'Göteborg'
  },
  malmo: {
    name: 'Malmö',
    city: 'Malmö',
    country: 'Sweden',
    lat: 55.6050,
    lon: 13.0038,
    useCoords: true,
    ifisCity: 'Göteborg'
  },
  uppsala: {
    name: 'Uppsala',
    city: 'Uppsala',
    country: 'Sweden',
    lat: 59.8586,
    lon: 17.6389,
    useCoords: true,
    ifisCity: 'Stockholm'
  },
  vasteras: {
    name: 'Västerås',
    city: 'Västerås',
    country: 'Sweden',
    lat: 59.6099,
    lon: 16.5448,
    useCoords: true,
    ifisCity: 'Stockholm'
  },
  orebro: {
    name: 'Örebro',
    city: 'Örebro',
    country: 'Sweden',
    lat: 59.2753,
    lon: 15.2134,
    useCoords: true,
    ifisCity: 'Stockholm'
  },
  linkoping: {
    name: 'Linköping',
    city: 'Linköping',
    country: 'Sweden',
    lat: 58.4108,
    lon: 15.6216,
    useCoords: true,
    ifisCity: 'Stockholm'
  },
  helsingborg: {
    name: 'Helsingborg',
    city: 'Helsingborg',
    country: 'Sweden',
    lat: 56.0465,
    lon: 12.6945,
    useCoords: true,
    ifisCity: 'Göteborg'
  },
  vasterhaninge: {
    name: 'Västerhaninge',
    city: 'Haninge',
    country: 'Sweden',
    lat: 59.1167,
    lon: 18.1000,
    useCoords: true,
    ifisCity: 'Stockholm'
  }
};

// Helper Utilities
function toRad(deg) { return deg * Math.PI / 180; }
function toDeg(rad) { return rad * 180 / Math.PI; }

function getDateForOffset(offset) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d;
}

function toAladhanDate(date) {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}-${month}-${year}`;
}

function toIfisDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function calculateQiblaBearing(lat, lon) {
  const kaabaLat = toRad(KAABA_LAT);
  const kaabaLon = toRad(KAABA_LON);
  const userLat = toRad(lat);
  const userLon = toRad(lon);
  const dLon = kaabaLon - userLon;
  const y = Math.sin(dLon);
  const x = Math.cos(userLat) * Math.tan(kaabaLat) - Math.sin(userLat) * Math.cos(dLon);
  let bearing = toDeg(Math.atan2(y, x));
  return (bearing + 360) % 360;
}

function getSelectedPlace() {
  return PLACES[placeSelect.value] || PLACES.stockholm;
}

function getSelectedSource() {
  return sourceSelect.value || 'ifis';
}

// Live Magnetometer Device Compass State
let currentCompassHeading = null;
let isSensorActive = false;
let lastVibeTime = 0;

const compassDial = document.getElementById('compass-dial');
const compassMarks = document.getElementById('compass-marks');
const alignmentBadge = document.getElementById('alignment-badge');
const compassSensorBtn = document.getElementById('compass-sensor-btn');
const sensorBtnText = document.getElementById('sensor-btn-text');
const compassSensorStatus = document.getElementById('compass-sensor-status');

function getCardinalDirection(angle) {
  const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return directions[Math.round(angle / 45) % 8];
}

function updateQiblaDisplay() {
  const place = getSelectedPlace();
  const bearing = calculateQiblaBearing(place.lat, place.lon);
  const bearingFormatted = `${bearing.toFixed(1)}° ${getCardinalDirection(bearing)}`;

  if (qiblaDegreesEl) qiblaDegreesEl.textContent = bearingFormatted;

  if (isSensorActive && currentCompassHeading !== null) {
    // Hide cardinal direction markings (N, S, E, W) in Live mode for a clean uncluttered view
    if (compassMarks) compassMarks.style.display = 'none';

    // Relative needle rotation: points toward Mecca as the user rotates the device
    let relativeAngle = (bearing - currentCompassHeading + 360) % 360;
    if (compassNeedle) compassNeedle.style.transform = `rotate(${relativeAngle.toFixed(1)}deg)`;

    // Check alignment threshold (within ±4 degrees)
    const diff = Math.abs(relativeAngle > 180 ? 360 - relativeAngle : relativeAngle);
    const isAligned = diff <= 4;

    if (isAligned) {
      if (compassDial) compassDial.classList.add('aligned');
      if (alignmentBadge) alignmentBadge.style.display = 'block';
      if (qiblaTextEl) qiblaTextEl.textContent = `🎯 PERFECT ALIGNMENT! Facing Mecca (${bearingFormatted})`;
      if (compassSensorStatus) compassSensorStatus.textContent = `Heading: ${currentCompassHeading.toFixed(0)}° • Hold steady`;

      const now = Date.now();
      if (now - lastVibeTime > 2000 && 'vibrate' in navigator) {
        lastVibeTime = now;
        try { navigator.vibrate([40, 60, 40]); } catch (_) {}
      }
    } else {
      if (compassDial) compassDial.classList.remove('aligned');
      if (alignmentBadge) alignmentBadge.style.display = 'none';
      if (qiblaTextEl) qiblaTextEl.textContent = `Target Qibla: ${bearingFormatted} (${place.name})`;
      if (compassSensorStatus) compassSensorStatus.textContent = `Rotate phone to align needle with 🕋 Kaaba (Device Heading: ${currentCompassHeading.toFixed(0)}°)`;
    }
  } else {
    // Static mode relative to North (Show N, E, S, W markings)
    if (compassMarks) {
      compassMarks.style.display = '';
      compassMarks.style.transform = 'rotate(0deg)';
    }
    if (compassDial) compassDial.classList.remove('aligned');
    if (alignmentBadge) alignmentBadge.style.display = 'none';
    if (qiblaTextEl) qiblaTextEl.textContent = `Qibla direction: ${bearingFormatted} from North (${place.name})`;
    if (compassNeedle) compassNeedle.style.transform = `rotate(${bearing.toFixed(1)}deg)`;
    if (compassSensorStatus) compassSensorStatus.textContent = 'Tap button below to turn your phone into a live real-time compass';
  }
}

// Live Magnetometer Orientation Listener
function handleDeviceOrientation(event) {
  let heading = null;

  // iOS Safari compass heading
  if (typeof event.webkitCompassHeading !== 'undefined' && event.webkitCompassHeading !== null) {
    heading = event.webkitCompassHeading;
  } else if (event.alpha !== null && typeof event.alpha !== 'undefined') {
    // Android device orientation absolute
    heading = (360 - event.alpha) % 360;
  }

  if (heading !== null && !isNaN(heading)) {
    currentCompassHeading = heading;
    updateQiblaDisplay();
  }
}

async function toggleLiveCompassSensor() {
  if (isSensorActive) {
    // Turn off
    window.removeEventListener('deviceorientationabsolute', handleDeviceOrientation, true);
    window.removeEventListener('deviceorientation', handleDeviceOrientation, true);
    isSensorActive = false;
    currentCompassHeading = null;
    if (compassSensorBtn) compassSensorBtn.classList.remove('active');
    if (sensorBtnText) sensorBtnText.textContent = 'Enable Live Device Compass';
    updateQiblaDisplay();
    return;
  }

  // Request iOS permission if required
  if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
    try {
      const response = await DeviceOrientationEvent.requestPermission();
      if (response !== 'granted') {
        alert('Compass permission denied. Please allow motion sensor access in your browser settings.');
        return;
      }
    } catch (err) {
      console.warn('Orientation permission error:', err);
    }
  }

  // Register listeners
  if ('ondeviceorientationabsolute' in window) {
    window.addEventListener('deviceorientationabsolute', handleDeviceOrientation, true);
  } else if ('ondeviceorientation' in window) {
    window.addEventListener('deviceorientation', handleDeviceOrientation, true);
  } else {
    alert('Device orientation sensors are not supported on this browser/device.');
    return;
  }

  isSensorActive = true;
  if (compassSensorBtn) compassSensorBtn.classList.add('active');
  if (sensorBtnText) sensorBtnText.textContent = 'Disable Live Sensor';
  updateQiblaDisplay();
}

// Play Notification Chime Sound
function playNotificationSound() {
  if (!isAudioEnabled) return;
  try {
    const audio = new Audio('adhan.wav');
    audio.play().catch(() => {
      playWebAudioChime();
    });
  } catch (_) {
    playWebAudioChime();
  }
}

// ── Full Adhan Playback ─────────────────────────────────────────────────────
// To change the recording, replace adhan.mp3 and update ADHAN_CREDIT.
const ADHAN_SRC = 'adhan.mp3';
const ADHAN_CREDIT = 'Mansour Al-Zahrani';
// Browsers slow down timers in background tabs, so allow a late start
const ADHAN_GRACE_MS = 90 * 1000;
const adhanCheck = document.getElementById('adhan-check');
const adhanPreviewBtn = document.getElementById('adhan-preview-btn');
const adhanStatus = document.getElementById('adhan-status');
const adhanBar = document.getElementById('adhan-bar');
const adhanBarText = document.getElementById('adhan-bar-text');
const adhanBarBtn = document.getElementById('adhan-bar-btn');
const adhanAudio = new Audio();
let isAdhanEnabled = localStorage.getItem('prayer-adhan') === 'on';
let isAdhanUnlocked = false;
let adhanLabel = '';
let adhanRequest = 0;
let adhanLoading = null;

// Load the whole file once. Playing it from memory works offline and avoids
// Safari's problems with range requests through a service worker.
function loadAdhan() {
  if (!adhanLoading) {
    adhanLoading = fetch(ADHAN_SRC)
      .then(res => {
        if (!res.ok) throw new Error(`Adhan download failed: ${res.status}`);
        return res.blob();
      })
      .then(blob => { adhanAudio.src = URL.createObjectURL(blob); })
      .catch(err => {
        adhanLoading = null;
        throw err;
      });
  }
  return adhanLoading;
}

function updateAdhanUi(state = 'idle') {
  adhanCheck.checked = isAdhanEnabled;
  adhanPreviewBtn.textContent = state === 'playing' ? 'Stop' : 'Preview';
  adhanBar.style.display = state === 'idle' ? 'none' : 'flex';
  adhanBarBtn.textContent = state === 'playing' ? 'Stop' : 'Play';
  adhanBarText.textContent = state === 'blocked' ? `${adhanLabel}: tap to play the adhan` : `Adhan: ${adhanLabel}`;
  if (!isAdhanEnabled) {
    adhanStatus.textContent = 'Off. Turn on to hear the adhan at prayer time.';
  } else if (!isAudioEnabled) {
    adhanStatus.textContent = 'On, but sound is muted. Tap the speaker icon at the top to unmute.';
  } else {
    adhanStatus.textContent = `✓ On for the prayers selected below. Keep the app open. Muezzin: ${ADHAN_CREDIT}.`;
  }
}

async function playAdhan(label) {
  const request = ++adhanRequest;
  adhanLabel = label;
  try {
    await loadAdhan();
    if (request !== adhanRequest) return;
    adhanAudio.muted = false;
    adhanAudio.currentTime = 0;
    await adhanAudio.play();
    isAdhanUnlocked = true;
    if (request === adhanRequest) updateAdhanUi('playing');
  } catch (err) {
    if (request !== adhanRequest) return;
    if (err.name === 'NotAllowedError') {
      // The browser needs a tap before it allows sound
      updateAdhanUi('blocked');
    } else {
      updateAdhanUi();
      showToast('Could not play the adhan. Check your connection.', 'error');
      playWebAudioChime();
    }
  }
}

function stopAdhan() {
  adhanRequest += 1;
  adhanAudio.pause();
  updateAdhanUi();
}

function isAdhanPlaying() {
  return !adhanAudio.paused && !adhanAudio.muted;
}

// The first tap after opening the app lets us start sound later on our own
async function unlockAdhan() {
  if (isAdhanUnlocked || !isAdhanEnabled || !adhanAudio.src || isAdhanPlaying()) return;
  const request = adhanRequest;
  try {
    adhanAudio.muted = true;
    await adhanAudio.play();
    isAdhanUnlocked = true;
    if (request === adhanRequest) {
      adhanAudio.pause();
      adhanAudio.currentTime = 0;
    }
  } catch (_) {
    // Still locked: the next tap tries again
  } finally {
    if (request === adhanRequest) adhanAudio.muted = false;
  }
}

function checkAdhan() {
  if (!isAdhanEnabled || !isAudioEnabled || !todayTimings) return;
  const now = new Date();
  const selectedMap = getNotifySelection();
  for (const prayer of PRAYERS) {
    const t = todayTimings[prayer];
    if (!selectedMap[prayer] || !t) continue;
    const [h, m] = t.split(':').map(Number);
    const due = new Date(now);
    due.setHours(h, m, 0, 0);
    const late = now - due;
    if (late < 0 || late > ADHAN_GRACE_MS) continue;
    // Remembered across reloads and tabs so each adhan plays only once
    const key = `${prayer}-${toIfisDate(now)}`;
    if (localStorage.getItem('prayer-adhan-last') === key) continue;
    localStorage.setItem('prayer-adhan-last', key);
    playAdhan(`${prayer} (${t})`);
  }
}

function setupAdhan() {
  updateAdhanUi();
  if (isAdhanEnabled) loadAdhan().catch(() => {});

  adhanCheck.addEventListener('change', () => {
    isAdhanEnabled = adhanCheck.checked;
    localStorage.setItem('prayer-adhan', isAdhanEnabled ? 'on' : 'off');
    if (!isAdhanEnabled) {
      stopAdhan();
      return;
    }
    if (!isAudioEnabled) setAudioEnabled(true);
    updateAdhanUi(isAdhanPlaying() ? 'playing' : 'idle');
    loadAdhan().catch(() => showToast('Could not download the adhan. Check your connection.', 'error'));
  });

  const toggle = () => (isAdhanPlaying() ? stopAdhan() : playAdhan(adhanLabel || 'Preview'));
  adhanBarBtn.addEventListener('click', toggle);
  adhanPreviewBtn.addEventListener('click', () => {
    if (!isAdhanPlaying()) adhanLabel = 'Preview';
    toggle();
  });
  adhanAudio.addEventListener('ended', () => updateAdhanUi());
  // Paused from outside the page, for example by headphones or a phone call
  adhanAudio.addEventListener('pause', () => {
    if (!adhanAudio.muted && !adhanAudio.ended) updateAdhanUi();
  });
  document.addEventListener('click', unlockAdhan);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) checkAdhan();
  });
  setInterval(checkAdhan, 5000);
}

// Fallback Web Audio API Bell Chime
function playWebAudioChime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const freqs = [329.63, 493.88, 659.25];
    freqs.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 2.0);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.1);
      osc.stop(ctx.currentTime + 2.0);
    });
  } catch (_) {}
}

// API Data Fetching
async function fetchIfis(place, dateStr) {
  async function loadFreshData() {
    try {
      const today = new Date().toISOString().slice(0, 10);
      let res = await fetch(`ifis-data.json?v=${today}`);
      if (!res.ok) {
        res = await fetch('ifis-data.json');
      }
      if (res.ok) {
        const data = await res.json();
        const hasData = Object.values(data).some(c => Object.keys(c).length > 0);
        if (hasData) {
          ifisCache = data;
          ifisLastRefresh = Date.now();
          try {
            localStorage.setItem('ifis-data-cache', JSON.stringify(data));
          } catch (_) {}
          return true;
        }
      }
    } catch (_) {}
    return false;
  }

  // 1. Restore from localStorage if memory cache is empty
  if (!ifisCache) {
    try {
      const stored = localStorage.getItem('ifis-data-cache');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed && typeof parsed === 'object') {
          const hasData = Object.values(parsed).some(c => Object.keys(c).length > 0);
          if (hasData) ifisCache = parsed;
        }
      }
    } catch (_) {}

    // Fetch fresh data if needed
    await loadFreshData();
  }

  // 2. If the requested date is missing from cache, attempt a fresh network refresh
  let cityData = ifisCache ? ifisCache[place.ifisCity] : null;
  if ((!cityData || !cityData[dateStr]) && Date.now() - ifisLastRefresh > IFIS_REFRESH_MS) {
    const refreshed = await loadFreshData();
    if (refreshed) {
      cityData = ifisCache ? ifisCache[place.ifisCity] : null;
    }
  }

  if (!cityData) return null;
  return cityData[dateStr] || null;
}

async function fetchAladhan(place, dateStr) {
  const baseParams = `method=3&date=${dateStr}`;
  const url = place.useCoords
    ? `https://api.aladhan.com/v1/timings/${dateStr}?latitude=${place.lat}&longitude=${place.lon}&${baseParams}`
    : `https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(place.city)}&country=${place.country}&${baseParams}`;
  const response = await fetch(url);
  const data = await response.json();
  return data.data.timings;
}

async function loadHijriDate() {
  const date = getDateForOffset(dayOffset);
  const dateStr = toAladhanDate(date);

  dateEl.textContent = date.toLocaleDateString('en-SE', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
  });

  try {
    const res = await fetch(`https://api.aladhan.com/v1/gToH?date=${dateStr}`);
    const data = await res.json();
    if (data.data && data.data.hijri) {
      const h = data.data.hijri;
      hijriEl.textContent = `${h.day} ${h.month.en} ${h.year} AH`;
    } else {
      hijriEl.textContent = '—';
    }
  } catch (e) {
    hijriEl.textContent = '—';
  }
}

function getCurrentPrayerIndex(timings) {
  if (dayOffset !== 0 || !timings) return -1;
  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();

  const toMins = (timeStr) => {
    if (!timeStr) return null;
    const match = String(timeStr).match(/^(\d{1,2}):(\d{2})/);
    if (!match) return null;
    return parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
  };

  const fajrMins = toMins(timings.Fajr);
  const sunriseMins = toMins(timings.Sunrise);
  const dhuhrMins = toMins(timings.Dhuhr);
  const asrMins = toMins(timings.Asr);
  const maghribMins = toMins(timings.Maghrib);
  const ishaMins = toMins(timings.Isha);

  // Fajr: Active from Fajr until Sunrise (or Dhuhr if Sunrise unavailable)
  if (fajrMins !== null && nowMins >= fajrMins) {
    const fajrEnd = sunriseMins !== null ? sunriseMins : dhuhrMins;
    if (fajrEnd === null || nowMins < fajrEnd) {
      return PRAYERS.indexOf('Fajr');
    }
  }

  // Dhuhr: Active from Dhuhr until Asr
  if (dhuhrMins !== null && nowMins >= dhuhrMins) {
    if (asrMins === null || nowMins < asrMins) {
      return PRAYERS.indexOf('Dhuhr');
    }
  }

  // Asr: Active from Asr until Maghrib
  if (asrMins !== null && nowMins >= asrMins) {
    if (maghribMins === null || nowMins < maghribMins) {
      return PRAYERS.indexOf('Asr');
    }
  }

  // Maghrib: Active from Maghrib until Isha
  if (maghribMins !== null && nowMins >= maghribMins) {
    if (ishaMins === null || nowMins < ishaMins) {
      return PRAYERS.indexOf('Maghrib');
    }
  }

  // Isha: Active from Isha until midnight (23:59)
  if (ishaMins !== null && nowMins >= ishaMins) {
    return PRAYERS.indexOf('Isha');
  }

  // Between Sunrise and Dhuhr, or past midnight before Fajr: no prayer active
  return -1;
}

let lastActiveIdx = null;

function updateActivePrayerHighlight(timings) {
  if (dayOffset !== 0 || !timings) return;
  const currentIdx = getCurrentPrayerIndex(timings);
  if (currentIdx === lastActiveIdx) return;
  lastActiveIdx = currentIdx;

  const activePrayerName = currentIdx >= 0 ? PRAYERS[currentIdx] : null;
  const prayerLis = prayerList.querySelectorAll('li[data-prayer]');
  prayerLis.forEach(li => {
    if (activePrayerName && li.dataset.prayer === activePrayerName) {
      li.classList.add('active');
    } else {
      li.classList.remove('active');
    }
  });
}

function getNextPrayerIndex(timings) {
  if (dayOffset !== 0) return -1;
  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  for (let i = 0; i < PRAYERS.length; i++) {
    const t = timings[PRAYERS[i]];
    if (!t) continue;
    const [h, m] = t.split(':').map(Number);
    if (h * 60 + m > nowMins) return i;
  }
  return -1;
}

async function loadPrayerTimes() {
  const place = getSelectedPlace();
  const date = getDateForOffset(dayOffset);
  const source = getSelectedSource();
  const token = ++loadToken;

  prayerList.innerHTML = '<li><span class="prayer-name">Loading prayer times…</span></li>';
  if (dayOffset !== 0) clearBanner();

  let timings = null;
  let usedSource = source;

  if (source === 'ifis') {
    timings = await fetchIfis(place, toIfisDate(date));
    if (!timings) usedSource = 'aladhan';
  }

  if (!timings) {
    try {
      timings = await fetchAladhan(place, toAladhanDate(date));
    } catch (e) {
      if (token !== loadToken) return;
      prayerList.innerHTML = '<li><span class="prayer-name">Failed to load prayer times</span></li>';
      return;
    }
  }

  // A newer request (city, day or midnight change) has replaced this one
  if (token !== loadToken) return;

  const sunriseTime = timings.Sunrise || '--:--';
  const sunsetTime = timings.Sunset || timings.Maghrib || '--:--';

  const headerSunrise = document.getElementById('header-sunrise-time');
  const headerSunset = document.getElementById('header-sunset-time');
  if (headerSunrise) headerSunrise.textContent = sunriseTime;
  if (headerSunset) headerSunset.textContent = sunsetTime;

  if (dayOffset === 0) {
    todayTimings = timings;
  }

  const currentIdx = getCurrentPrayerIndex(timings);
  lastActiveIdx = currentIdx;

  prayerList.innerHTML = '';
  DISPLAY_ITEMS.forEach(item => {
    const li = document.createElement('li');
    if (item.isPrayer) {
      li.dataset.prayer = item.key;
      const pIdx = PRAYERS.indexOf(item.key);
      if (pIdx === currentIdx) li.classList.add('active');
      const icon = PRAYER_ICONS[item.key] || '🕌';
      li.innerHTML = `
        <span class="prayer-name"><span class="prayer-icon">${icon}</span> ${item.name}</span>
        <span class="prayer-time">${timings[item.key] || '--:--'}</span>
      `;
    } else {
      li.classList.add('prayer-item--sun');
      const timeVal = item.key === 'Sunrise' ? sunriseTime : sunsetTime;
      li.innerHTML = `
        <span class="prayer-name">
          <span class="prayer-icon">${item.icon}</span> ${item.name}
          <span class="sun-badge">${item.label}</span>
        </span>
        <span class="prayer-time">${timeVal}</span>
      `;
    }
    prayerList.appendChild(li);
  });

  if (source === 'ifis' && usedSource === 'aladhan') {
    const notice = document.createElement('li');
    notice.className = 'source-notice';
    notice.innerHTML = '<span>IFIS data unavailable — showing Aladhan (MWL)</span>';
    prayerList.appendChild(notice);
  }

  if (source === 'ifis' && usedSource === 'ifis' && place.useCoords) {
    const notice = document.createElement('li');
    notice.className = 'source-notice';
    notice.innerHTML = `<span>IFIS times are for ${place.ifisCity} — Aladhan recommended for ${place.name}</span>`;
    prayerList.appendChild(notice);
  }

  startNextPrayerBanner(timings);
  if (dayOffset === 0 && notifyCheck.checked) {
    scheduleNotifications(timings);
  }
}

// Next Prayer Countdown & Progress Bar
function clearBanner() {
  bannerToken += 1;
  if (bannerInterval) {
    clearInterval(bannerInterval);
    bannerInterval = null;
  }
  document.getElementById('next-prayer-banner').style.display = 'none';
}

async function startNextPrayerBanner(todayTimings) {
  clearBanner();
  const token = bannerToken;
  if (dayOffset !== 0) return;

  const banner = document.getElementById('next-prayer-banner');
  const labelEl = document.getElementById('banner-label');
  const nameEl = document.getElementById('banner-prayer-name');
  const atEl = document.getElementById('banner-prayer-at');
  const countdownEl = document.getElementById('banner-countdown');
  const progressBar = document.getElementById('prayer-progress-bar');

  function formatCountdown(diff) {
    const totalSecs = Math.max(0, Math.floor(diff / 1000));
    const hours = Math.floor(totalSecs / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    const secs = totalSecs % 60;
    if (hours > 0) return `in ${hours}h ${mins}m ${secs}s`;
    if (mins > 0) return `in ${mins}m ${String(secs).padStart(2, '0')}s`;
    return `in ${secs}s`;
  }

  function findNextFromTimings(timings, baseDate) {
    let next = null;
    let prev = null;
    const now = Date.now();

    for (let i = 0; i < PRAYERS.length; i++) {
      const prayer = PRAYERS[i];
      const t = timings[prayer];
      if (!t) continue;
      const [h, m] = t.split(':').map(Number);
      const target = new Date(baseDate);
      target.setHours(h, m, 0, 0);

      if (target.getTime() > now) {
        if (!next) {
          next = { name: prayer, time: t, target, diff: target - now };
          // Previous prayer is either the one right before or start of day
          if (i > 0 && timings[PRAYERS[i - 1]]) {
            const [ph, pm] = timings[PRAYERS[i - 1]].split(':').map(Number);
            const pTarget = new Date(baseDate);
            pTarget.setHours(ph, pm, 0, 0);
            prev = pTarget;
          } else {
            const pTarget = new Date(baseDate);
            pTarget.setHours(0, 0, 0, 0);
            prev = pTarget;
          }
        }
      }
    }
    return { next, prev };
  }

  function startTicking(next, prevTarget, label) {
    banner.style.display = '';
    labelEl.textContent = label;
    nameEl.textContent = next.name;
    atEl.textContent = `at ${next.time}`;
    countdownEl.textContent = formatCountdown(next.target - Date.now());

    const totalDuration = next.target - (prevTarget ? prevTarget.getTime() : (next.target - 4 * 3600 * 1000));

    function updateProgress() {
      const remaining = next.target - Date.now();
      if (remaining <= 0) {
        startNextPrayerBanner(todayTimings);
        if (todayTimings) updateActivePrayerHighlight(todayTimings);
        return;
      }
      countdownEl.textContent = formatCountdown(remaining);
      const elapsed = totalDuration - remaining;
      const pct = Math.min(100, Math.max(0, (elapsed / totalDuration) * 100));
      if (progressBar) progressBar.style.width = `${pct}%`;
      if (todayTimings) updateActivePrayerHighlight(todayTimings);
    }

    updateProgress();
    bannerInterval = setInterval(updateProgress, 1000);
  }

  const { next: todayNext, prev: prevTarget } = findNextFromTimings(todayTimings, new Date());
  if (todayNext) {
    startTicking(todayNext, prevTarget, 'Next Prayer');
    return;
  }

  // Tomorrow's First Prayer
  const place = getSelectedPlace();
  const source = getSelectedSource();
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);

  let tomorrowTimings = null;
  if (source === 'ifis') tomorrowTimings = await fetchIfis(place, toIfisDate(tomorrow));
  if (!tomorrowTimings) {
    try { tomorrowTimings = await fetchAladhan(place, toAladhanDate(tomorrow)); } catch (_) {}
  }
  if (!tomorrowTimings || token !== bannerToken) return;

  const { next: tomorrowNext } = findNextFromTimings(tomorrowTimings, tomorrow);
  if (tomorrowNext) {
    startTicking(tomorrowNext, null, "Tomorrow's First Prayer");
  }
}

// ── Web Push & Service Worker Notifications ─────────────────────────────────

function urlBase64ToUint8Array(base64) {
  const pad = '='.repeat((4 - base64.length % 4) % 4);
  const b64 = (base64 + pad).replace(/-/g, '+').replace(/_/g, '/');
  return new Uint8Array([...atob(b64)].map(c => c.charCodeAt(0)));
}

// --- Per-Prayer Notification Preferences Helper ---
function getNotifySelection() {
  const defaults = { Fajr: true, Dhuhr: true, Asr: true, Maghrib: true, Isha: true };
  try {
    const stored = localStorage.getItem('prayer-notify-selection');
    return stored ? { ...defaults, ...JSON.parse(stored) } : defaults;
  } catch (_) {
    return defaults;
  }
}

function saveNotifySelection(selection) {
  try {
    localStorage.setItem('prayer-notify-selection', JSON.stringify(selection));
  } catch (_) {}
}

async function subscribeToPush(timings) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;

  try {
    const reg = await navigator.serviceWorker.ready;
    const subscription = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
    });

    const now = new Date();
    const selectedMap = getNotifySelection();
    const prayers = PRAYERS.map(name => {
      if (!selectedMap[name]) return null;
      const t = timings[name];
      if (!t) return null;
      const [h, m] = t.split(':').map(Number);
      const target = new Date(now);
      target.setHours(h, m, 0, 0);
      if (target <= now) return null;
      return { name, time: t, ts: target.getTime() };
    }).filter(Boolean);

    // Try posting to Cloudflare Worker backend if available
    try {
      await fetch(`${WORKER_URL}/subscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subscription, prayers, city: getSelectedPlace().name }),
      });
    } catch (_) {
      // Backend worker offline or unconfigured; Service Worker local notifications are active
    }
  } catch (e) {
    console.log('Local notifications active (push subscription fallback):', e);
  }
}

// Changing city or source while viewing another day must still update today's
// times, because alerts and the adhan use them
async function refreshTodayTimings() {
  if (dayOffset === 0) return;
  const token = loadToken;
  const place = getSelectedPlace();
  const today = new Date();
  todayTimings = null;
  let timings = null;
  if (getSelectedSource() === 'ifis') timings = await fetchIfis(place, toIfisDate(today));
  if (!timings) {
    try { timings = await fetchAladhan(place, toAladhanDate(today)); } catch (_) {}
  }
  if (timings && token === loadToken) todayTimings = timings;
}

function clearNotifyTimers() {
  if (notifyInterval) {
    clearInterval(notifyInterval);
    notifyInterval = null;
  }
}

function checkAndNotify() {
  if (!todayTimings || !notifyCheck.checked) return;
  const now = new Date();
  const todayStr = toIfisDate(now);
  const nowH = now.getHours();
  const nowM = now.getMinutes();
  const selectedMap = getNotifySelection();

  PRAYERS.forEach(prayer => {
    if (!selectedMap[prayer]) return;
    const t = todayTimings[prayer];
    if (!t) return;
    const [h, m] = t.split(':').map(Number);
    const key = `${prayer}-${todayStr}`;

    if (h === nowH && m === nowM && !notifiedKeys[key]) {
      notifiedKeys[key] = true;
      // The full adhan replaces the short chime
      if (!isAdhanEnabled) playNotificationSound();
      
      if ('Notification' in window && Notification.permission === 'granted') {
        if (navigator.serviceWorker && navigator.serviceWorker.controller) {
          navigator.serviceWorker.ready.then(reg => {
            reg.showNotification('Prayer Time', {
              body: `It's time for ${prayer} (${t})`,
              icon: 'icon-192.png',
              badge: 'icon-192.png',
              tag: `prayer-${prayer}`,
              renotify: true
            });
          });
        } else {
          new Notification('Prayer Time', {
            body: `It's time for ${prayer} (${t})`,
            icon: 'icon-192.png',
            tag: prayer
          });
        }
      }
    }
  });
}

function countUpcoming(timings) {
  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const selectedMap = getNotifySelection();

  return PRAYERS.filter(p => {
    if (!selectedMap[p]) return false;
    const t = timings[p];
    if (!t) return false;
    const [h, m] = t.split(':').map(Number);
    return (h * 60 + m) > nowMins;
  }).length;
}

async function scheduleNotifications(timings) {
  todayTimings = timings;
  clearNotifyTimers();

  if (!notifyCheck.checked) return;

  const upcoming = countUpcoming(timings);
  if (upcoming === 0) {
    notifyStatus.textContent = 'No remaining prayers today';
    return;
  }

  subscribeToPush(timings);
  notifyInterval = setInterval(checkAndNotify, 15000);
  checkAndNotify();

  notifyStatus.textContent = `✓ ${upcoming} prayer alert${upcoming > 1 ? 's' : ''} active today. Keep the app open to receive them, or use the calendar alarms below.`;
}

// ── 30-Day Phone System Calendar (.ics) Alarm Generator & Manager ─────────
async function generateIcsCalendarAlarms(clearAll = false) {
  const syncBtn = document.getElementById('sync-calendar-btn');
  const clearBtn = document.getElementById('clear-calendar-btn');
  const calStatus = document.getElementById('cal-status');
  const place = getSelectedPlace();
  const source = getSelectedSource();

  if (calStatus) calStatus.textContent = clearAll ? 'Generating calendar removal request...' : 'Updating 30-day prayer calendar alarms...';
  if (syncBtn) syncBtn.style.opacity = '0.5';
  if (clearBtn) clearBtn.style.opacity = '0.5';

  if (clearAll) {
    const clearedSelection = { Fajr: false, Dhuhr: false, Asr: false, Maghrib: false, Isha: false };
    saveNotifySelection(clearedSelection);
    const chipChecks = document.querySelectorAll('.prayer-select-check');
    chipChecks.forEach(chk => { chk.checked = false; });
  }

  const events = [];
  const today = new Date();
  const selectedMap = clearAll ? {} : getNotifySelection();
  // Must grow on every export, or calendars ignore a re-added prayer after a cancellation
  const sequence = Math.floor(Date.now() / 1000);

  for (let d = 0; d < 30; d++) {
    const targetDate = new Date(today);
    targetDate.setDate(today.getDate() + d);

    let timings = null;
    if (source === 'ifis') timings = await fetchIfis(place, toIfisDate(targetDate));
    if (!timings) {
      try { timings = await fetchAladhan(place, toAladhanDate(targetDate)); } catch (_) {}
    }

    if (!timings) continue;

    PRAYERS.forEach(prayer => {
      const t = timings[prayer];
      if (!t) return;
      const [h, m] = t.split(':').map(Number);

      const startDate = new Date(targetDate);
      startDate.setHours(h, m, 0, 0);

      const endDate = new Date(startDate);
      endDate.setMinutes(startDate.getMinutes() + 20);

      function formatIcsTime(dt) {
        return dt.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
      }

      const uid = `prayer-${prayer.toLowerCase()}-${toIfisDate(targetDate)}@prayertimes.se`;
      const dtStart = formatIcsTime(startDate);
      const dtEnd = formatIcsTime(endDate);

      const isSelected = !clearAll && !!selectedMap[prayer];

      if (isSelected) {
        // Active selected prayer: STATUS:CONFIRMED with VALARM trigger
        events.push([
          'BEGIN:VEVENT',
          `UID:${uid}`,
          `DTSTAMP:${formatIcsTime(new Date())}`,
          `DTSTART:${dtStart}`,
          `DTEND:${dtEnd}`,
          'STATUS:CONFIRMED',
          `SEQUENCE:${sequence}`,
          `SUMMARY:🕌 ${prayer} Prayer Time (${t})`,
          `DESCRIPTION:It is time for ${prayer} prayer in ${place.name} (${t}).`,
          'BEGIN:VALARM',
          'TRIGGER:-PT0M',
          'ACTION:DISPLAY',
          `DESCRIPTION:It's time for ${prayer} prayer`,
          'END:VALARM',
          'END:VEVENT'
        ].join('\r\n'));
      } else {
        // Unselected or cleared prayer: STATUS:CANCELLED to cancel in phone calendar
        events.push([
          'BEGIN:VEVENT',
          `UID:${uid}`,
          `DTSTAMP:${formatIcsTime(new Date())}`,
          `DTSTART:${dtStart}`,
          `DTEND:${dtEnd}`,
          'STATUS:CANCELLED',
          `SEQUENCE:${sequence}`,
          `SUMMARY:🕌 ${prayer} Prayer Time (Cancelled)`,
          'END:VEVENT'
        ].join('\r\n'));
      }
    });
  }

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Prayer Times Sweden//EN',
    'CALSCALE:GREGORIAN',
    `METHOD:${clearAll ? 'CANCEL' : 'PUBLISH'}`,
    'X-WR-CALNAME:Prayer Times Sweden',
    'X-WR-TIMEZONE:Europe/Stockholm',
    ...events,
    'END:VCALENDAR'
  ].join('\r\n');

  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = clearAll ? `Clear-Prayer-Alarms-30Days.ics` : `Update-Prayer-Alarms-${place.name.replace(/\s+/g, '-')}-30Days.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  if (calStatus) {
    calStatus.textContent = clearAll
      ? `✓ Downloaded calendar cancellation file! Open it to cancel all prayer alarms in your calendar app. All prayer alert toggles have been cleared.`
      : `✓ Updated 30-day prayer alarms! Open the file to apply your new selection to your phone calendar.`;
  }

  if (syncBtn) syncBtn.style.opacity = '1';
  if (clearBtn) clearBtn.style.opacity = '1';
}

// ── 30-Day Mobile-Friendly Prayer Schedule PDF Exporter ────────────────────
async function download30DaySchedule() {
  const pdfBtn = document.getElementById('download-schedule-pdf-btn');
  const statusEl = document.getElementById('download-status');
  const place = getSelectedPlace();
  const sourceKey = getSelectedSource();

  if (statusEl) statusEl.textContent = 'Generating 30-day prayer timetable PDF...';
  if (pdfBtn) pdfBtn.style.opacity = '0.5';

  const rows = [];
  const today = new Date();

  for (let d = 0; d < 30; d++) {
    const targetDate = new Date(today);
    targetDate.setDate(today.getDate() + d);

    let timings = null;
    let isFallback = false;
    if (sourceKey === 'ifis') timings = await fetchIfis(place, toIfisDate(targetDate));
    if (!timings) {
      isFallback = sourceKey === 'ifis';
      try { timings = await fetchAladhan(place, toAladhanDate(targetDate)); } catch (_) {}
    }

    if (!timings) continue;

    const dateStr = toIfisDate(targetDate);
    const dayName = targetDate.toLocaleDateString('en-US', { weekday: 'short' });
    const fajr = timings.Fajr || '--:--';
    const sunrise = timings.Sunrise || '--:--';
    const dhuhr = timings.Dhuhr || '--:--';
    const asr = timings.Asr || '--:--';
    const sunset = timings.Sunset || timings.Maghrib || '--:--';
    const maghrib = timings.Maghrib || '--:--';
    const isha = timings.Isha || '--:--';

    rows.push({ isFallback, date: dateStr, day: dayName, fajr, sunrise, dhuhr, asr, sunset, maghrib, isha });
  }

  const fallbackCount = rows.filter(r => r.isFallback).length;
  const isMixed = fallbackCount > 0 && fallbackCount < rows.length;
  let sourceName = 'Aladhan (MWL Method)';
  if (sourceKey === 'ifis' && fallbackCount < rows.length) {
    sourceName = `IFIS (${place.ifisCity})${isMixed ? ', * = Aladhan (MWL)' : ''}`;
  }

  const startDateStr = rows.length > 0 ? rows[0].date : toIfisDate(today);
  const endDateStr = rows.length > 0 ? rows[rows.length - 1].date : toIfisDate(today);
  const generatedDateStr = toIfisDate(today);

  if (!window.jspdf || !window.jspdf.jsPDF) {
    if (statusEl) statusEl.textContent = 'PDF generator loading... please try again in a moment.';
    if (pdfBtn) pdfBtn.style.opacity = '1';
    return;
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  // Emerald Header Banner
  doc.setFillColor(15, 81, 50); // #0f5132
  doc.rect(0, 0, 210, 20, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('30-DAY ISLAMIC PRAYER SCHEDULE', 105, 11, { align: 'center' });
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.text('PRAYER TIMES SWEDEN', 105, 16.5, { align: 'center' });

  // Compact Metadata Card Box
  doc.setDrawColor(226, 232, 240); // #e2e8f0
  doc.setFillColor(248, 250, 252); // #f8fafc
  doc.roundedRect(12, 23, 186, 17, 2, 2, 'FD');

  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85); // #334155
  doc.setFont('helvetica', 'bold');
  doc.text('City:', 16, 28.5);
  doc.text('Period:', 110, 28.5);
  doc.text('Calculation Method:', 16, 34.5);
  doc.text('Generated On:', 110, 34.5);

  doc.setFont('helvetica', 'normal');
  doc.text(`${place.name} (${place.country})`, 48, 28.5);
  doc.text(`${startDateStr} to ${endDateStr} (${rows.length} Days)`, 138, 28.5);
  doc.text(sourceName, 48, 34.5);
  doc.text(generatedDateStr, 138, 34.5);

  // Timetable AutoTable (Single Page Compact Layout)
  const head = [['Date', 'Day', 'Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Sunset', 'Maghrib', 'Isha']];
  const body = rows.map(r => [isMixed && r.isFallback ? `${r.date} *` : r.date, r.day, r.fajr, r.sunrise, r.dhuhr, r.asr, r.sunset, r.maghrib, r.isha]);

  doc.autoTable({
    startY: 43,
    head: head,
    body: body,
    theme: 'grid',
    headStyles: {
      fillColor: [15, 81, 50],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
      fontSize: 8,
      cellPadding: 1.2
    },
    bodyStyles: {
      fontSize: 7,
      textColor: [30, 41, 59],
      halign: 'center',
      cellPadding: 1
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    },
    columnStyles: {
      0: { cellWidth: 26, fontStyle: 'bold' },
      1: { cellWidth: 16 },
      2: { cellWidth: 20 },
      3: { cellWidth: 24 },
      4: { cellWidth: 20 },
      5: { cellWidth: 20 },
      6: { cellWidth: 24 },
      7: { cellWidth: 20 },
      8: { cellWidth: 20 }
    },
    margin: { left: 10, right: 10 }
  });

  if (fallbackCount > 0) {
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text(
      isMixed
        ? '* IFIS had not published this date. Time from Aladhan (MWL Method).'
        : 'IFIS had not published these dates. Times are from Aladhan (MWL Method).',
      14, 281
    );
  }

  // Page Footer
  const pageCount = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text('Generated by Prayer Times Sweden (prayertimes.se)', 14, 287);
    doc.text(`Page ${i} of ${pageCount}`, 196, 287, { align: 'right' });
  }

  doc.save(`Prayer-Schedule-${place.name.replace(/\s+/g, '-')}-30Days.pdf`);

  if (statusEl) {
    statusEl.textContent = `✓ Downloaded 30-day prayer schedule PDF for ${place.name}!`;
  }
  showToast(`Downloaded 30-day PDF schedule for ${place.name}!`, 'success');

  if (pdfBtn) pdfBtn.style.opacity = '1';
}

async function enableNotifications() {
  if (!('Notification' in window)) {
    notifyStatus.textContent = 'Notifications are not supported in this browser';
    notifyCheck.checked = false;
    return false;
  }

  let perm = Notification.permission;
  if (perm === 'default') {
    perm = await Notification.requestPermission();
  }

  if (perm !== 'granted') {
    notifyStatus.textContent = 'Permission denied — please enable in browser settings';
    notifyCheck.checked = false;
    localStorage.setItem('prayer-notify', 'off');
    return false;
  }

  return true;
}

async function handleNotifyToggle() {
  if (notifyCheck.checked) {
    const ok = await enableNotifications();
    if (!ok) return;
    localStorage.setItem('prayer-notify', 'on');

    const place = getSelectedPlace();
    const source = getSelectedSource();
    let timings = null;
    if (source === 'ifis') timings = await fetchIfis(place, toIfisDate(new Date()));
    if (!timings) {
      try { timings = await fetchAladhan(place, toAladhanDate(new Date())); } catch (_) {}
    }
    if (timings) scheduleNotifications(timings);
  } else {
    clearNotifyTimers();
    localStorage.setItem('prayer-notify', 'off');
    notifyStatus.textContent = 'Prayer alerts disabled';
  }
}

// Trigger Test Notification
function triggerTestNotification() {
  playNotificationSound();
  if ('Notification' in window && Notification.permission === 'granted') {
    if (navigator.serviceWorker && navigator.serviceWorker.controller) {
      navigator.serviceWorker.ready.then(reg => {
        reg.showNotification('Test Prayer Alert', {
          body: 'Notification service is working perfectly!',
          icon: 'icon-192.png',
          tag: 'test-prayer',
          renotify: true
        });
      });
    } else {
      new Notification('Test Prayer Alert', {
        body: 'Notification service is working perfectly!',
        icon: 'icon-192.png'
      });
    }
    notifyStatus.textContent = '✓ Test notification fired successfully!';
    showToast('Test notification fired successfully!', 'info');
  } else {
    notifyCheck.checked = true;
    handleNotifyToggle();
  }
}

// GPS Location Handler
function handleGpsLocation() {
  if (!navigator.geolocation) {
    alert('Geolocation is not supported by your browser');
    return;
  }

  gpsBtn.style.opacity = '0.5';
  navigator.geolocation.getCurrentPosition(pos => {
    gpsBtn.style.opacity = '1';
    const lat = pos.coords.latitude;
    const lon = pos.coords.longitude;

    // Find nearest city in PLACES
    let nearestKey = 'stockholm';
    let minDist = Infinity;

    Object.keys(PLACES).forEach(key => {
      const p = PLACES[key];
      const d = Math.hypot(p.lat - lat, p.lon - lon);
      if (d < minDist) {
        minDist = d;
        nearestKey = key;
      }
    });

    placeSelect.value = nearestKey;
    localStorage.setItem('prayer-place', nearestKey);
    loadPrayerTimes();
    refreshTodayTimings();
    updateQiblaDisplay();
    showToast(`Detected location: ${PLACES[nearestKey].name}`, 'success');
  }, () => {
    gpsBtn.style.opacity = '1';
    showToast('Unable to retrieve location', 'error');
  });
}

// Theme & Audio Controls
let setAudioEnabled = () => {};

function initThemeAndAudio() {
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
  const applyTheme = () => {
    document.documentElement.dataset.theme =
      localStorage.getItem('prayer-theme') || (systemDark.matches ? 'dark' : 'light');
  };
  applyTheme();
  systemDark.addEventListener('change', applyTheme);

  themeToggleBtn.addEventListener('click', () => {
    const current = document.documentElement.dataset.theme;
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('prayer-theme', next);
    showToast(`Theme switched to ${next} mode`, 'info', 2000);
  });

  function updateAudioIcons() {
    audioIconOn.style.display = isAudioEnabled ? '' : 'none';
    audioIconOff.style.display = isAudioEnabled ? 'none' : '';
  }

  setAudioEnabled = (enabled) => {
    isAudioEnabled = enabled;
    localStorage.setItem('prayer-audio', enabled ? 'on' : 'off');
    updateAudioIcons();
  };

  updateAudioIcons();
  audioToggleBtn.addEventListener('click', () => {
    setAudioEnabled(!isAudioEnabled);
    if (isAudioEnabled) {
      playNotificationSound();
      updateAdhanUi(isAdhanPlaying() ? 'playing' : 'idle');
    } else {
      stopAdhan();
    }
  });
}

function updateDayButtons() {
  const isToday = dayOffset === 0;
  todayBtn.disabled = isToday;
  prevDayBtn.disabled = isToday;
}

// Move an app left open (or resumed) past midnight on to the new day
function checkDayRollover() {
  if (toIfisDate(new Date()) === currentDayKey) return;
  dayOffset = 0;
  notifiedKeys = {};
  refreshDayDependent();
}

function refreshDayDependent() {
  currentDayKey = toIfisDate(new Date());
  loadHijriDate();
  loadPrayerTimes();
  updateDayButtons();
}

function init() {
  initThemeAndAudio();

  const savedSource = localStorage.getItem('prayer-source');
  if (savedSource && (savedSource === 'ifis' || savedSource === 'aladhan')) {
    sourceSelect.value = savedSource;
  }

  const savedPlace = localStorage.getItem('prayer-place');
  if (savedPlace && PLACES[savedPlace]) {
    placeSelect.value = savedPlace;
  }

  refreshDayDependent();
  updateQiblaDisplay();

  placeSelect.addEventListener('change', () => {
    localStorage.setItem('prayer-place', placeSelect.value);
    loadPrayerTimes();
    refreshTodayTimings();
    updateQiblaDisplay();
  });

  sourceSelect.addEventListener('change', () => {
    localStorage.setItem('prayer-source', sourceSelect.value);
    loadPrayerTimes();
    refreshTodayTimings();
  });

  gpsBtn.addEventListener('click', handleGpsLocation);

  prevDayBtn.addEventListener('click', () => {
    if (dayOffset === 0) return;
    dayOffset -= 1;
    refreshDayDependent();
  });

  nextDayBtn.addEventListener('click', () => {
    dayOffset += 1;
    refreshDayDependent();
  });

  todayBtn.addEventListener('click', () => {
    if (dayOffset === 0) return;
    dayOffset = 0;
    refreshDayDependent();
  });

  if (localStorage.getItem('prayer-notify') === 'on') {
    notifyCheck.checked = true;
    handleNotifyToggle();
  } else {
    notifyStatus.textContent = 'Toggle switch to enable prayer alerts';
  }

  notifyCheck.addEventListener('change', handleNotifyToggle);
  testNotifyBtn.addEventListener('click', triggerTestNotification);
  if (compassSensorBtn) compassSensorBtn.addEventListener('click', toggleLiveCompassSensor);
  const syncCalendarBtn = document.getElementById('sync-calendar-btn');
  if (syncCalendarBtn) syncCalendarBtn.addEventListener('click', () => generateIcsCalendarAlarms(false));
  const clearCalendarBtn = document.getElementById('clear-calendar-btn');
  if (clearCalendarBtn) clearCalendarBtn.addEventListener('click', () => generateIcsCalendarAlarms(true));
  const downloadPdfBtn = document.getElementById('download-schedule-pdf-btn');
  if (downloadPdfBtn) downloadPdfBtn.addEventListener('click', () => download30DaySchedule());

  // Init Per-Prayer Notification Checkboxes
  const initialSelection = getNotifySelection();
  const chipChecks = document.querySelectorAll('.prayer-select-check');
  chipChecks.forEach(chk => {
    const prayerName = chk.dataset.prayer;
    if (prayerName) chk.checked = !!initialSelection[prayerName];
    chk.addEventListener('change', () => {
      const currentSelection = getNotifySelection();
      currentSelection[prayerName] = chk.checked;
      saveNotifySelection(currentSelection);
      if (todayTimings && notifyCheck.checked) {
        scheduleNotifications(todayTimings);
      }
    });
  });

  setupAdhan();
  setInterval(checkDayRollover, 15000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) checkDayRollover();
  });

  // Help Modal Setup
  setupHelpModal();
  setupPwaInstallBanner();
}

// Floating Toast Notification System
function showToast(message, type = 'info', duration = 3500) {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const icons = {
    success: '✓',
    warning: '⚠️',
    error: '✕',
    info: 'ℹ️'
  };

  const toast = document.createElement('div');
  toast.className = `toast toast--${type}`;
  toast.innerHTML = `
    <span class="toast-icon">${icons[type] || 'ℹ️'}</span>
    <span class="toast-msg">${message}</span>
    <button type="button" class="toast-close" aria-label="Close">&times;</button>
  `;

  const removeToast = () => {
    toast.classList.add('toast--hiding');
    setTimeout(() => {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 250);
  };

  toast.querySelector('.toast-close').addEventListener('click', removeToast);
  container.appendChild(toast);

  setTimeout(removeToast, duration);
}

// PWA Deferred Install Prompt Manager
let deferredInstallPrompt = null;

function setupPwaInstallBanner() {
  const banner = document.getElementById('pwa-install-banner');
  const installBtn = document.getElementById('pwa-install-btn');
  const dismissBtn = document.getElementById('pwa-dismiss-btn');
  if (!banner || !installBtn) return;

  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
  const isDismissed = localStorage.getItem('pwa-banner-dismissed') === 'true';

  if (isStandalone || isDismissed) return;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    banner.style.display = 'flex';
  });

  installBtn.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    banner.style.display = 'none';
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    if (outcome === 'accepted') {
      showToast('App installed successfully!', 'success');
    }
    deferredInstallPrompt = null;
  });

  if (dismissBtn) {
    dismissBtn.addEventListener('click', () => {
      banner.style.display = 'none';
      localStorage.setItem('pwa-banner-dismissed', 'true');
    });
  }
}

function setupHelpModal() {
  if (!helpModalBtn || !helpModal) return;

  const openModal = () => {
    helpModal.style.display = 'flex';
    helpModal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    if (closeHelpModalBtn) closeHelpModalBtn.focus();
  };

  const closeModal = () => {
    helpModal.style.display = 'none';
    helpModal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    helpModalBtn.focus();
  };

  helpModalBtn.addEventListener('click', openModal);
  if (closeHelpModalBtn) closeHelpModalBtn.addEventListener('click', closeModal);

  helpModal.addEventListener('click', (e) => {
    if (e.target === helpModal) closeModal();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && helpModal.style.display === 'flex') {
      closeModal();
    }
  });

  // Keep keyboard focus inside the open dialog
  helpModal.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const buttons = helpModal.querySelectorAll('button');
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });

  // Tab switching logic
  const tabBtns = helpModal.querySelectorAll('.tab-btn');
  const tabContents = helpModal.querySelectorAll('.tab-content');

  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetTab = btn.dataset.tab;
      tabBtns.forEach(b => b.classList.remove('active'));
      tabContents.forEach(c => c.classList.remove('active'));

      btn.classList.add('active');
      const activeContent = document.getElementById(`tab-${targetTab}`);
      if (activeContent) activeContent.classList.add('active');
    });
  });
}

// Service Worker Registration
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(err => {
    console.warn('Service Worker registration failed:', err);
  });
}

init();
