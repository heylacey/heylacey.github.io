/**
 * daisy.js — scroll-driven intro (introtosite.html, daisy.html)
 *
 * Required ids: cover, experience, newName, newNameText, stem, portal,
 * portalVideo, enterBtn, coverTitle
 *
 * Optional: scrollArt — PNG layer in the tan transition (between hero & bloom)
 * Optional: ambientMusicBtn — play/pause user-chosen ambient MP3
 * Optional: daisyRain — container for scroll-tied falling daisy images
 * Optional: stickerPopLayer — click (after scrolling past hero) pops sticker PNGs one-by-one
 *
 * Optional:
 *   oldName — legacy “previous name” beat; omit for greeting-only flow
 *   preLine, subLine — transitional copy
 */
(function () {
  "use strict";

  function init() {
    const cover = document.getElementById("cover");
    const section = document.getElementById("experience");
    const oldName = document.getElementById("oldName");
    const newName = document.getElementById("newName");
    const newNameText = document.getElementById("newNameText");
    const preLine = document.getElementById("preLine");
    const subLine = document.getElementById("subLine");
    const stem = document.getElementById("stem");
    const portal = document.getElementById("portal");
    const video = document.getElementById("portalVideo");
    const enterBtn = document.getElementById("enterBtn");
    const coverTitle = document.getElementById("coverTitle");
    const scrollArt = document.getElementById("scrollArt");
    const ambientMusicBtn = document.getElementById("ambientMusicBtn");
    const daisyRain = document.getElementById("daisyRain");
    const stickerPopLayer = document.getElementById("stickerPopLayer");

    const greetingOnly = !oldName;

    let stickersComplete = false;
    let stickersRunning = false;
    let stickerTimeouts = [];

    const STICKER_SRCS = [
      "https://static.wixstatic.com/media/0caac7_10b68f4354bb429faf69a42a9da6c3ff~mv2.png",
      "https://static.wixstatic.com/media/0caac7_c10d17553f9f42b0b7fdf3a8d9b705d4~mv2.png",
      "https://static.wixstatic.com/media/0caac7_96208299e6924a1c8fc1563fa14c7502~mv2.png",
      "https://static.wixstatic.com/media/0caac7_2e00ce91c92a44beadbd94d0c8ad2889~mv2.png",
    ];

    /** Regions (percent) keep stickers spread across the viewport */
    const STICKER_REGIONS = [
      { left: [6, 38], top: [10, 42] },
      { left: [56, 88], top: [8, 40] },
      { left: [8, 42], top: [54, 86] },
      { left: [54, 90], top: [52, 86] },
    ];

    function randomBetween(a, b) {
      return a + Math.random() * (b - a);
    }

    function shuffleInPlace(arr) {
      let i = arr.length;
      let j;
      let t;
      while (i > 0) {
        j = Math.floor(Math.random() * i);
        i -= 1;
        t = arr[i];
        arr[i] = arr[j];
        arr[j] = t;
      }
      return arr;
    }

    function buildStickerPlan() {
      const srcOrder = shuffleInPlace([0, 1, 2, 3]);
      const regionOrder = shuffleInPlace([0, 1, 2, 3]);
      const out = [];
      let k;
      for (k = 0; k < 4; k++) {
        const reg = STICKER_REGIONS[regionOrder[k]];
        out.push({
          src: STICKER_SRCS[srcOrder[k]],
          left: randomBetween(reg.left[0], reg.left[1]),
          top: randomBetween(reg.top[0], reg.top[1]),
          rot: randomBetween(-22, 22),
        });
      }
      return out;
    }

    function clickPathIgnoresSticker(path, excludeIds) {
      let i;
      let el;
      for (i = 0; i < path.length; i++) {
        el = path[i];
        if (!el || el.nodeType !== 1) continue;
        if (
          el.id &&
          excludeIds.indexOf(el.id) !== -1
        ) {
          return true;
        }
        if (
          el.classList &&
          el.classList.contains("ambient-music-btn")
        ) {
          return true;
        }
      }
      return false;
    }

    function clearStickerTimeouts() {
      stickerTimeouts.forEach(function (id) {
        clearTimeout(id);
      });
      stickerTimeouts = [];
    }

    function appendSticker(plan) {
      const img = document.createElement("img");
      img.src = plan.src;
      img.alt = "";
      img.className = "sticker-pop";
      img.decoding = "async";
      img.style.setProperty("--sx", plan.left + "%");
      img.style.setProperty("--sy", plan.top + "%");
      img.style.setProperty("--srot", plan.rot + "deg");
      stickerPopLayer.appendChild(img);
    }

    function runStickerSequence() {
      if (!stickerPopLayer || stickersRunning || stickersComplete) return;

      const reduceMotion =
        typeof window.matchMedia !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      stickersRunning = true;
      document.body.classList.remove("stickers-armed");

      const plan = buildStickerPlan();

      if (reduceMotion) {
        let i;
        for (i = 0; i < plan.length; i++) {
          appendSticker(plan[i]);
        }
        stickersRunning = false;
        stickersComplete = true;
        return;
      }

      let cumulative = 0;
      let n;
      for (n = 0; n < plan.length; n++) {
        (function (idx, delay) {
          const tid = window.setTimeout(function () {
            appendSticker(plan[idx]);
            if (idx === plan.length - 1) {
              stickersRunning = false;
              stickersComplete = true;
            }
          }, delay);
          stickerTimeouts.push(tid);
        })(n, cumulative);
        cumulative += 2200 + Math.random() * 1400;
      }
    }

    function onStickerDocumentClick(e) {
      if (!stickerPopLayer || stickersComplete || stickersRunning) return;

      const cr = cover.getBoundingClientRect();
      const pastHero = cr.bottom < window.innerHeight * 0.42;
      if (!pastHero) return;

      const path =
        typeof e.composedPath === "function"
          ? e.composedPath()
          : [];
      const ids = ["ambientMusicBtn", "enterBtn", "coverTitle"];
      if (clickPathIgnoresSticker(path, ids)) return;

      runStickerSequence();
    }

    if (stickerPopLayer) {
      document.addEventListener("click", onStickerDocumentClick, true);
    }

    const DAISY_RAIN_IMG =
      "https://static.wixstatic.com/media/0caac7_6460e94c01394dc585243820ba71c4a1~mv2.png";

    function fillDaisyRain(container) {
      if (!container || container.childElementCount > 0) return;
      var reduce =
        typeof window.matchMedia !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      var count = reduce ? 0 : 34;
      var i;
      for (i = 0; i < count; i++) {
        var img = document.createElement("img");
        img.src = DAISY_RAIN_IMG;
        img.alt = "";
        img.className = "daisy-rain__flake";
        img.decoding = "async";
        img.loading = "lazy";
        img.style.setProperty("--left", Math.random() * 100 + "%");
        img.style.setProperty("--dur", 7 + Math.random() * 12 + "s");
        img.style.setProperty("--delay", -(Math.random() * 22) + "s");
        img.style.setProperty("--sz", 14 + Math.random() * 40 + "px");
        img.style.setProperty("--drift", (Math.random() - 0.5) * 110 + "px");
        img.style.setProperty("--rot", 280 + Math.random() * 520 + "deg");
        container.appendChild(img);
      }
    }

    fillDaisyRain(daisyRain);

    const AMBIENT_MUSIC_SRC =
      "https://static.wixstatic.com/mp3/0caac7_64430a77343e4cf4a79f85143d4f0d68.mp3";

    let ambientAudio = null;
    if (ambientMusicBtn) {
      ambientAudio = new Audio(AMBIENT_MUSIC_SRC);
      ambientAudio.preload = "metadata";
      ambientAudio.loop = true;
      ambientAudio.volume = 0.72;

      function syncAmbientUi() {
        const playing = ambientAudio && !ambientAudio.paused;
        ambientMusicBtn.classList.toggle("is-playing", playing);
        ambientMusicBtn.setAttribute("aria-pressed", playing ? "true" : "false");
        ambientMusicBtn.setAttribute(
          "aria-label",
          playing ? "Pause music" : "Play music"
        );
      }

      ambientMusicBtn.addEventListener("click", function () {
        if (!ambientAudio) return;
        if (ambientAudio.paused) {
          ambientAudio.play().catch(function () {});
        } else {
          ambientAudio.pause();
        }
      });

      ambientAudio.addEventListener("play", syncAmbientUi);
      ambientAudio.addEventListener("pause", syncAmbientUi);
    }

    const bloomSound = new Audio(
      "https://static.wixstatic.com/mp3/0caac7_7aa074790e634b969eb48b2812f5e4ea.mp3"
    );
    bloomSound.preload = "auto";
    bloomSound.volume = 0;
    let soundPlayed = false;

    function playBloomSound() {
      bloomSound.currentTime = 0;
      bloomSound.play();
      const fadeAudio = setInterval(function () {
        if (bloomSound.volume < 0.22) {
          bloomSound.volume += 0.02;
        } else {
          clearInterval(fadeAudio);
        }
      }, 60);
    }

    /** Lands in the tan “scroll art” beat (full PNG + stem + rain), not section top (progress 0). */
    const GO_TO_BLOOM_PROGRESS = 0.26;

    function goToBloom() {
      const total = Math.max(section.offsetHeight - window.innerHeight, 1);
      const sectionTop =
        window.scrollY + section.getBoundingClientRect().top;
      let y = sectionTop + GO_TO_BLOOM_PROGRESS * total;
      const maxScroll = Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight
      );
      y = Math.min(Math.max(0, y), maxScroll);
      window.scrollTo({
        top: y,
        behavior: "smooth",
      });
    }

    enterBtn.onclick = goToBloom;

    coverTitle.addEventListener("click", goToBloom);
    coverTitle.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        goToBloom();
      }
    });

    function setGlitchIntensity(progress) {
      if (greetingOnly) {
        document.body.classList.toggle(
          "portal-chaos",
          progress > 0.4 && progress < 0.68
        );
      } else {
        document.body.classList.toggle(
          "portal-chaos",
          progress > 0.52 && progress < 0.78
        );
      }

      if (oldName) {
        const oldGlitchZone = progress >= 0.28 && progress < 0.48;
        oldName.classList.toggle("intense", oldGlitchZone);
        oldName.classList.toggle("glitch-jitter", oldGlitchZone);
      }

      if (preLine) {
        const preGlitch = progress >= 0.62 && progress < 0.72;
        preLine.classList.toggle("intense", preGlitch);
        preLine.classList.toggle("glitch-jitter", preGlitch);
      }

      let newBurst;
      if (greetingOnly) {
        newBurst = progress >= 0.62 && progress < 0.82;
      } else {
        newBurst = progress >= 0.75 && progress < 0.88;
      }
      newNameText.classList.toggle("intense", newBurst);
      newNameText.classList.toggle(
        "glitch-jitter",
        newBurst && (greetingOnly ? progress < 0.74 : progress < 0.82)
      );

      const coverRectGlitch = cover.getBoundingClientRect();
      const hg = Math.min(
        Math.max(-coverRectGlitch.top / window.innerHeight, 0),
        1
      );
      const coverGlitch = hg > 0.02 && hg < 0.98;
      coverTitle.classList.toggle("intense", coverGlitch);
    }

    function tickFromScroll() {
      const rect = section.getBoundingClientRect();
      const total = Math.max(section.offsetHeight - window.innerHeight, 1);
      const progress = Math.min(Math.max(-rect.top / total, 0), 1);

      const coverRect = cover.getBoundingClientRect();
      const heroProgress = Math.min(
        Math.max(-coverRect.top / window.innerHeight, 0),
        1
      );
      cover.style.opacity = 1 - heroProgress;
      cover.style.transform =
        "translateY(-" + heroProgress * 80 + "px)";

      setGlitchIntensity(progress);

      if (greetingOnly) {
        /* Greeting → scroll → stem → bloom → name (no “old name” beat) */
        if (progress >= 0.06 && progress < 0.38) {
          const g = (progress - 0.06) / 0.32;
          stem.style.height = g * 200 + "px";
        } else if (progress >= 0.38) {
          stem.style.height = "200px";
        } else {
          stem.style.height = "0";
        }

        if (progress > 0.34) {
          const bloom = Math.min((progress - 0.34) / 0.4, 1);
          portal.style.opacity = bloom;
          if (video.duration) {
            video.currentTime = bloom * video.duration;
          }
        } else {
          portal.style.opacity = 0;
        }

        if (progress > 0.52) {
          const fade = Math.min((progress - 0.52) / 0.38, 1);
          newName.style.opacity = fade;
          newName.style.transform =
            "scale(" + (1.15 - fade * 0.15) + ")";
        } else {
          newName.style.opacity = 0;
        }

        /* Illustration in empty tan: fades in after hero, out before name dominates */
        if (scrollArt) {
          let artOp = 0;
          if (progress < 0.04) {
            artOp = 0;
          } else if (progress < 0.17) {
            artOp = (progress - 0.04) / 0.13;
          } else if (progress < 0.36) {
            artOp = 1;
          } else if (progress < 0.52) {
            artOp = 1 - (progress - 0.36) / 0.16;
          } else {
            artOp = 0;
          }
          const hb = Math.min(1, Math.max(0, (heroProgress - 0.08) / 0.35));
          const combined = artOp * hb;
          scrollArt.style.opacity = String(combined);
          scrollArt.style.transform =
            "translateY(" + (1 - combined) * 18 + "px) scale(" +
            (0.94 + 0.06 * combined) +
            ")";
        }

        if (progress > 0.66 && !soundPlayed) {
          playBloomSound();
          soundPlayed = true;
        }
        if (progress < 0.48) {
          soundPlayed = false;
        }

        if (subLine) {
          subLine.style.opacity = 0;
        }
        if (preLine) {
          preLine.style.opacity = 0;
        }
      } else {
        /* Legacy: previous name fades, then stem / portal / preline / new name */
        if (progress < 0.45) {
          const fade = progress / 0.45;
          oldName.style.opacity = 1 - fade;
          oldName.style.transform = "scale(" + (1 - fade * 0.1) + ")";
          oldName.style.filter = "blur(" + fade * 2 + "px)";
        } else {
          oldName.style.opacity = 0;
        }

        if (progress > 0.45) {
          stem.style.height = ((progress - 0.45) / 0.2) * 200 + "px";
        }

        if (progress > 0.55) {
          const bloom = (progress - 0.55) / 0.45;
          portal.style.opacity = bloom;
          if (video.duration) {
            video.currentTime = bloom * video.duration;
          }
        }

        if (progress > 0.6 && progress < 0.85 && preLine) {
          const fade = (progress - 0.6) / 0.15;
          preLine.style.opacity = Math.min(fade, 1);
          preLine.style.transform =
            "translateX(-50%) translateY(" + (1 - fade) * 30 + "px)";
        } else if (preLine) {
          preLine.style.opacity = 0;
        }

        if (progress > 0.75) {
          const fade = (progress - 0.75) / 0.25;
          newName.style.opacity = fade;
          newName.style.transform =
            "scale(" + (1.15 - fade * 0.15) + ")";
        } else {
          newName.style.opacity = 0;
        }

        if (progress > 0.9 && subLine) {
          subLine.style.opacity = (progress - 0.9) / 0.1;
        } else if (subLine) {
          subLine.style.opacity = 0;
        }

        if (progress > 0.82 && !soundPlayed) {
          playBloomSound();
          soundPlayed = true;
        }

        if (progress < 0.7) {
          soundPlayed = false;
        }
      }

      if (daisyRain) {
        var rainOp = 0;
        if (progress > 0.012 && progress < 0.96) {
          var enter = Math.min(1, (progress - 0.012) / 0.15);
          var hb = Math.min(1, 0.2 + heroProgress * 0.8);
          var tail =
            progress > 0.85 ? 1 - (progress - 0.85) / 0.14 : 1;
          rainOp = enter * hb * tail;
        }
        daisyRain.style.opacity = String(
          Math.min(1, Math.max(0, rainOp))
        );
      }

      if (stickerPopLayer) {
        const crArmed = cover.getBoundingClientRect();
        const pastHeroArmed = crArmed.bottom < window.innerHeight * 0.42;
        document.body.classList.toggle(
          "stickers-armed",
          pastHeroArmed && !stickersComplete && !stickersRunning
        );
      }
    }

    window.addEventListener("scroll", tickFromScroll, { passive: true });
    window.addEventListener("resize", tickFromScroll);

    tickFromScroll();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
