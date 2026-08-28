// Load JS when window is done loading
window.addEventListener("load", function() {
  // Check to make sure standard revealjs worked.
  if (typeof Reveal === "undefined") return;

  // The math on these slides never changes after the first typeset, so each
  // slide is typeset once (flagged via dataset) rather than on every fragment.
  const typesetSlideOnce = function(slide) {
    if (typeof MathJax === "undefined" || !MathJax.typesetPromise) return;
    if (slide.dataset.mathjaxTypesetDone === "1") return;
    slide.dataset.mathjaxTypesetDone = "1";
    return MathJax.typesetPromise([slide]).catch(function() {});
  };

  const typesetPipelineSlide = function(slide) {
    if (!slide || !slide.classList.contains("data-pipeline-slide")) return;
    return typesetSlideOnce(slide);
  };

  const localBoxWithin = function(el, root) {
    const elRect = el.getBoundingClientRect();
    const rootRect = root.getBoundingClientRect();
    const scale = root.offsetWidth > 0 ? rootRect.width / root.offsetWidth : 1;
    return {
      left: (elRect.left - rootRect.left) / scale,
      top: (elRect.top - rootRect.top) / scale,
      width: elRect.width / scale,
      height: elRect.height / scale
    };
  };


  const layoutPipelineGivenLossHighlight = function(block) {
    const mjx = block.querySelector('mjx-container[jax="CHTML"]');
    if (!mjx) return;

    const lossL = mjx.querySelector('[class*="pipeline-mjx-given-loss-a"]');
    const lossText = mjx.querySelector('[class*="pipeline-mjx-given-loss-b"]');
    if (!lossL || !lossText) return;

    const cellB = lossText.closest("mjx-mtd") || lossText;
    const row = lossL.closest("mjx-mtr");

    if (getComputedStyle(mjx).position === "static") {
      mjx.style.position = "relative";
    }

    const boxL = localBoxWithin(lossL, mjx);
    const boxB = localBoxWithin(cellB, mjx);
    const rowBox = row ? localBoxWithin(row, mjx) : null;

    const fontSize = parseFloat(getComputedStyle(block).fontSize) || 16;
    const padX = fontSize * 0.02;
    const padY = fontSize * 0.06;

    const left = boxL.left - padX;
    const right = boxB.left + boxB.width + padX;
    const width = right - left;
    const top = rowBox ? rowBox.top - padY * 0.5 : boxL.top - padY * 0.5;
    const height = rowBox ? rowBox.height + padY : boxL.height + padY;

    if (width <= 0 || height <= 0) return;

    let overlay = mjx.querySelector(":scope > .pipeline-given-loss-hl");
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.className = "pipeline-given-loss-hl";
      overlay.setAttribute("aria-hidden", "true");
      mjx.insertBefore(overlay, mjx.firstChild);
    }

    overlay.style.left = left + "px";
    overlay.style.top = top + "px";
    overlay.style.width = width + "px";
    overlay.style.height = height + "px";
  };

  const syncPipelineGivenLossHighlights = function(slide) {
    if (!slide || !slide.classList.contains("data-pipeline-slide")) return;
    slide.querySelectorAll(".pipeline-given-block").forEach(layoutPipelineGivenLossHighlight);
  };

  const syncPipelineSlideState = function(slide) {
    if (!slide || !slide.classList.contains("data-pipeline-slide")) return;

    let eqMax = 0;
    slide.querySelectorAll(".pipeline-eq-stack > .fragment[data-fragment-index]").forEach(function(frag) {
      if (!frag.classList.contains("visible")) return;
      const n = parseInt(frag.getAttribute("data-fragment-index"), 10);
      if (Number.isFinite(n) && n > eqMax) eqMax = n;
    });

    if (eqMax >= 8) {
      slide.dataset.pipelineEqMax = String(eqMax);
      slide.dataset.pipelineEqActive = "1";
    } else {
      delete slide.dataset.pipelineEqMax;
      delete slide.dataset.pipelineEqActive;
    }

    const currentFrag = slide.querySelector(
      ".pipeline-eq-stack > .fragment.current-fragment[data-fragment-index]"
    );
    if (currentFrag) {
      slide.dataset.pipelineEqCurrent = currentFrag.getAttribute("data-fragment-index");
    } else {
      delete slide.dataset.pipelineEqCurrent;
    }

    const walkAnnot = eqMax < 8 && slide.querySelector(
      ".pipeline-walk-pred-block > .fragment.pipeline-walk-annot-frag.visible"
    );
    if (walkAnnot) {
      slide.dataset.pipelineWalkAnnot = "1";
    } else {
      delete slide.dataset.pipelineWalkAnnot;
    }

    slide.querySelectorAll(".pipeline-walk-pred-block").forEach(function(block) {
      if (block.querySelector(":scope > .fragment.pipeline-walk-annot-frag.visible")) {
        block.dataset.pipelineWalkAnnot = "1";
      } else {
        delete block.dataset.pipelineWalkAnnot;
      }
    });
    slide.querySelectorAll(".pipeline-walk-j-block").forEach(function(block) {
      if (block.querySelector(":scope > .fragment.pipeline-walk-annot-frag.visible")) {
        block.dataset.pipelineWalkAnnot = "1";
      } else {
        delete block.dataset.pipelineWalkAnnot;
      }
    });
  };

  const refreshPipelineSlide = function(slide) {
    if (!slide || !slide.classList.contains("data-pipeline-slide")) return;
    syncPipelineSlideState(slide);
    return Promise.resolve(typesetPipelineSlide(slide)).then(function() {
      requestAnimationFrame(function() {
        requestAnimationFrame(function() {
          syncPipelineGivenLossHighlights(slide);
        });
      });
    });
  };

  const typesetGoalsContributionsSlide = function(slide) {
    if (!slide || !slide.classList.contains("goals-contributions-slide")) return;
    return typesetSlideOnce(slide);
  };

  const typesetEventStudySlide = function(slide) {
    if (!slide || !slide.classList.contains("event-study-slide")) return Promise.resolve();
    return Promise.resolve(typesetSlideOnce(slide));
  };

  const syncEventStudyHighlights = function(slide) {
    if (!slide || !slide.classList.contains("event-study-slide")) return;
    const hlTrigger = slide.querySelector(".event-study-eq-frag-trigger");
    const active = !!(hlTrigger && hlTrigger.classList.contains("visible"));
    slide.classList.toggle("event-study-hl-active", active);
    const hlBlock = slide.querySelector("#event-study-hl-block");
    if (hlBlock) hlBlock.classList.toggle("event-study-hl-on", active);
  };

  const syncTwfeSlideState = function(slide) {
    if (!slide || !slide.classList.contains("twfe-slide")) return;

    let max = 0;
    slide.querySelectorAll("li.fragment[data-fragment-index]").forEach(function(frag) {
      if (!frag.classList.contains("visible")) return;
      const n = parseInt(frag.getAttribute("data-fragment-index"), 10);
      if (Number.isFinite(n) && n > max) max = n;
    });

    const current = slide.querySelector("li.fragment.current-fragment[data-fragment-index]");
    const currentIdx = current ? current.getAttribute("data-fragment-index") : null;

    let hl = "";
    if (currentIdx === "2") hl = "y";
    else if (max >= 3 && max < 5) hl = "d";
    else if (currentIdx === "5") hl = "x";
    else if (currentIdx === "6") hl = "fe";

    if (hl) slide.dataset.twfeHl = hl;
    else delete slide.dataset.twfeHl;

    if (max >= 5) slide.dataset.twfeHideTreatmentSubs = "1";
    else delete slide.dataset.twfeHideTreatmentSubs;

    if (max >= 6) slide.dataset.twfeHideControlsSubs = "1";
    else delete slide.dataset.twfeHideControlsSubs;
  };

  const syncEffectSizesSlideState = function(slide) {
    if (!slide || !slide.classList.contains("effect-sizes-slide")) return;

    let eqMax = 0;
    slide.querySelectorAll(".effect-sizes-eq-stack > .fragment[data-fragment-index]").forEach(function(frag) {
      if (!frag.classList.contains("visible")) return;
      const n = parseInt(frag.getAttribute("data-fragment-index"), 10);
      if (Number.isFinite(n) && n > eqMax) eqMax = n;
    });

    if (eqMax >= 6) slide.dataset.effectSizesEqActive = "1";
    else delete slide.dataset.effectSizesEqActive;

    if (eqMax >= 8) slide.dataset.effectSizesEqPhase2 = "1";
    else delete slide.dataset.effectSizesEqPhase2;
  };

  const syncSpilloverSlideState = function(slide) {
    if (!slide || !slide.classList.contains("spillover-slide")) return;

    if (slide.querySelector(".spillover-map-swap.fragment.visible")) {
      slide.dataset.spilloverMapSwap = "1";
    } else {
      delete slide.dataset.spilloverMapSwap;
    }

    const colByFrag = {
      2: "west",
      3: "mainlinie",
      4: "catholic",
      5: "fed",
      6: "media",
      7: "metro",
      8: "inv",
      9: "contig"
    };
    const visibleCols = [];
    Object.keys(colByFrag).forEach(function(idx) {
      const frag = slide.querySelector('[data-fragment-index="' + idx + '"].fragment.visible');
      if (frag) visibleCols.push(colByFrag[idx]);
    });

    if (visibleCols.length) slide.dataset.spilloverCols = visibleCols.join(" ");
    else delete slide.dataset.spilloverCols;
  };

  const syncPcbdColumnSwaps = function(col, chain) {
    if (!col) return;

    let max = 0;
    col.querySelectorAll(".pcbd-swap.fragment.visible").forEach(function(frag) {
      const n = parseInt(frag.getAttribute("data-fragment-index"), 10);
      if (Number.isFinite(n) && n > max) max = n;
    });

    const maxPos = chain.indexOf(max);
    let hasVisibleSwap = false;
    col.querySelectorAll(".pcbd-swap").forEach(function(frag) {
      const n = parseInt(frag.getAttribute("data-fragment-index"), 10);
      const pos = chain.indexOf(n);
      const suppress = maxPos >= 0 && pos >= 0 && pos < maxPos;
      frag.classList.toggle("pcbd-swap-suppressed", suppress);
      if (frag.classList.contains("visible")) hasVisibleSwap = true;
    });

    if (hasVisibleSwap) col.dataset.pcbdSwapActive = "1";
    else delete col.dataset.pcbdSwapActive;
  };

  const syncPcbdSlideState = function(slide) {
    if (!slide || !slide.classList.contains("pcbd-slide")) return;

    const hamburg = slide.querySelector(".pcbd-col-hamburg");
    const saxony = slide.querySelector(".pcbd-col-saxony");
    syncPcbdColumnSwaps(hamburg, [0, 7, 8, 12, 13]);
    syncPcbdColumnSwaps(saxony, [14, 16, 21, 22]);

    // Saxony replaces Hamburg in the same left slot; keep bullets from shifting.
    if (hamburg) {
      if (saxony && saxony.dataset.pcbdSwapActive) hamburg.dataset.pcbdSuperseded = "1";
      else delete hamburg.dataset.pcbdSuperseded;
    }

    slide.querySelectorAll(".pcbd-buildup, .pcbd-sweep, .pcbd-three-col-bullets").forEach(function(list) {
      const hasVisible = !!list.querySelector("li.fragment.visible");
      if (hasVisible) list.dataset.pcbdHasVisible = "1";
      else delete list.dataset.pcbdHasVisible;
    });

    if (slide.querySelector(".pcbd-phase-sweep.visible")) {
      slide.dataset.pcbdPhaseSweep = "1";
    } else {
      delete slide.dataset.pcbdPhaseSweep;
    }

    if (slide.querySelector(".pcbd-phase-three.visible")) {
      slide.dataset.pcbdPhaseThree = "1";
    } else {
      delete slide.dataset.pcbdPhaseThree;
    }
  };

  const syncLandtagExtractionSlideState = function(slide) {
    if (!slide || !slide.classList.contains("landtag-extraction-slide")) return;

    if (slide.querySelector(".landtag-flow-focus-trigger.visible")) {
      slide.dataset.landtagFlowFocus = "1";
    } else {
      delete slide.dataset.landtagFlowFocus;
    }
  };

  const syncDefinitionsRadicalRightSlideState = function(slide) {
    // no-op: chyron defs are hover-only
  };

  const syncLossFunctionSlideState = function(slide) {
    const body = slide && slide.querySelector(".loss-function-body");
    if (!body) return;

    slide.dataset.lossFunction = "1";

    if (body.querySelector(".loss-function-summary.visible")) {
      slide.dataset.lossFunctionSummary = "1";
    } else {
      delete slide.dataset.lossFunctionSummary;
    }
  };

  const syncMainstreamResponsesSlideState = function(slide) {
    if (!slide || !slide.classList.contains("mainstream-responses-slide")) return;

    const setBodyHidden = function(itemIdx, hidden) {
      const item = slide.querySelector(
        '.mainstream-response-item[data-fragment-index="' + itemIdx + '"]'
      );
      const body = item && item.querySelector(".mainstream-response-body");
      if (body) body.classList.toggle("mainstream-response-body-hidden", hidden);
    };

    setBodyHidden(1, !!slide.querySelector(
      '.mainstream-response-item[data-fragment-index="2"].visible'
    ));
    setBodyHidden(2, !!slide.querySelector(
      '.mainstream-response-item[data-fragment-index="3"].visible'
    ));
    setBodyHidden(3, !!slide.querySelector(".mainstream-responses-footer .fragment.visible"));
  };

  const syncPlaceboSlideState = function(slide) {
    if (!slide || !slide.classList.contains("placebo-slide")) return;

    const introItem = slide.querySelector(
      '.placebo-text-list > li.fragment[data-fragment-index="0"]'
    );
    const listItemVisible = !!slide.querySelector(
      '.placebo-text-list > li.fragment[data-fragment-index="1"].visible'
    );
    if (introItem) introItem.classList.toggle("placebo-item-hidden", listItemVisible);

    if (slide.querySelector(".placebo-text-list ul > li.fragment.visible")) {
      slide.dataset.placeboSubBullets = "1";
    } else {
      delete slide.dataset.placeboSubBullets;
    }

    if (slide.querySelector(".placebo-figure-swap.fragment.visible")) {
      slide.dataset.placeboFigureSwap = "1";
    } else {
      delete slide.dataset.placeboFigureSwap;
    }
  };

  const syncTreatmentTimingSlideState = function(slide) {
    if (!slide || !slide.classList.contains("treatment-timing-slide")) return;

    slide.querySelectorAll(".treatment-timing-item").forEach(function(item) {
      const subsUl = item.querySelector(".treatment-timing-sub-bullets");
      if (!subsUl) return;

      let anySubShown = false;
      subsUl.querySelectorAll(":scope > li.fragment").forEach(function(sub) {
        const subIdx = parseInt(sub.getAttribute("data-fragment-index"), 10);
        const hideEl = item.querySelector(
          '.treatment-timing-sub-hide[data-fragment-index="' + (subIdx + 1) + '"]'
        );
        const hidden = hideEl && hideEl.classList.contains("visible");
        const shown = sub.classList.contains("visible") && !hidden;
        sub.classList.toggle("treatment-timing-sub-bullet-hidden", !shown);
        if (shown) anySubShown = true;
      });

      subsUl.classList.toggle("treatment-timing-sub-bullets-hidden", !anySubShown);
      if (anySubShown) {
        item.dataset.timingSubBullets = "1";
      } else {
        delete item.dataset.timingSubBullets;
      }
    });

    if (slide.querySelector(".treatment-timing-figure-swap.fragment.visible")) {
      slide.dataset.treatmentTimingFigureSwap = "1";
    } else {
      delete slide.dataset.treatmentTimingFigureSwap;
    }
  };

  const syncWhyStudyLandtageSlideState = function(slide) {
    if (!slide || !slide.classList.contains("why-study-landtage-slide")) return;

    if (slide.querySelector(".why-study-landtage-timing-swap.fragment.visible")) {
      slide.dataset.whyStudyTimingSwap = "1";
    } else {
      delete slide.dataset.whyStudyTimingSwap;
    }
  };

  const syncChanceTimingSlideState = function(slide) {
    if (!slide || !slide.classList.contains("chance-timing-slide")) return;

    if (slide.querySelector(".chance-timing-figure-swap.fragment.visible")) {
      slide.dataset.chanceTimingFigureSwap = "1";
    } else {
      delete slide.dataset.chanceTimingFigureSwap;
    }
  };

  // Forward click on the portrait-swap fragment first flashes a red X over
  // Lucke, holds for a second, then releases so Petry crossfades in. Going
  // backwards (or restoring state) skips the X entirely.
  const clearAfdLuckeXHold = function(slide) {
    if (!slide) return;
    if (slide._afdXHoldTimer) {
      clearTimeout(slide._afdXHoldTimer);
      slide._afdXHoldTimer = null;
    }
    slide.classList.remove("afd-x-hold");
  };

  const beginAfdLuckeXHold = function(slide) {
    if (!slide) return;
    clearAfdLuckeXHold(slide);
    slide.classList.add("afd-x-hold");
    slide._afdXHoldTimer = setTimeout(function() {
      slide._afdXHoldTimer = null;
      slide.classList.remove("afd-x-hold");
    }, 1000);
  };

  const syncAfdRadicalSlideState = function(slide) {
    if (!slide || !slide.classList.contains("afd-radical-slide")) return;

    if (slide.querySelector(".afd-portrait-swap.visible")) {
      slide.dataset.afdPortraitSwap = "1";
    } else {
      delete slide.dataset.afdPortraitSwap;
      clearAfdLuckeXHold(slide);
    }

    if (slide.querySelector(".afd-petry-caption.visible")) {
      slide.dataset.afdPetryCaption = "1";
    } else {
      delete slide.dataset.afdPetryCaption;
    }
  };

  const getAfdEvidenceQuoteScrim = function(slide) {
    let scrim = slide.querySelector(":scope > .afd-ev-quote-scrim");
    if (!scrim) {
      scrim = document.createElement("div");
      scrim.className = "afd-ev-quote-scrim";
      scrim.setAttribute("aria-hidden", "true");
      slide.insertBefore(scrim, slide.firstChild);
    }
    return scrim;
  };

  const clearAfdEvidenceCollageArtifacts = function(slide) {
    document.querySelectorAll(".slide-background[data-afd-ev-bg-dim]").forEach(function(bg) {
      delete bg.dataset.afdEvBgDim;
    });

    const sections = slide
      ? [slide]
      : document.querySelectorAll("section.afd-evidence-collage-slide");
    sections.forEach(function(section) {
      section.classList.remove("afd-ev-quote-active");
      const scrim = section.querySelector(":scope > .afd-ev-quote-scrim");
      if (scrim) scrim.style.opacity = "";
    });
  };

  const applyAfdEvidenceCollageState = function(slide) {
    if (!slide || !slide.classList.contains("afd-evidence-collage-slide")) return;

    const hasAnyFragment = !!slide.querySelector(":scope > .fragment.visible");
    const quoteVisible = !!slide.querySelector(":scope > .afd-ev-quote.fragment.visible");

    slide.classList.toggle("afd-ev-quote-active", quoteVisible);
    getAfdEvidenceQuoteScrim(slide).style.opacity = "";

    const bg = typeof Reveal.getSlideBackground === "function"
      ? Reveal.getSlideBackground(slide)
      : null;
    if (bg) {
      if (hasAnyFragment) bg.dataset.afdEvBgDim = "1";
      else delete bg.dataset.afdEvBgDim;
    }
  };

  const syncAfdEvidenceCollageSlideState = function(slide) {
    if (!slide || !slide.classList.contains("afd-evidence-collage-slide")) {
      return;
    }

    applyAfdEvidenceCollageState(slide);
    requestAnimationFrame(function() {
      applyAfdEvidenceCollageState(slide);
    });
  };

  let newsIntroDimmedBg = null;

  const syncDeckWideRevealState = function(slide) {
    const reveal = document.querySelector(".reveal");
    if (!reveal) return;

    reveal.classList.toggle("reveal-on-title-slide", !!(slide && slide.id === "title-slide"));

    let bg = null;
    if (
      slide &&
      slide.classList.contains("news-intro-slide") &&
      slide.querySelector(".fragment.visible") &&
      typeof Reveal.getSlideBackground === "function"
    ) {
      bg = Reveal.getSlideBackground(slide) || null;
    }

    if (newsIntroDimmedBg && newsIntroDimmedBg !== bg) {
      delete newsIntroDimmedBg.dataset.newsIntroBgDim;
    }
    if (bg) bg.dataset.newsIntroBgDim = "1";
    newsIntroDimmedBg = bg;
  };

  const syncMixedFirstItemState = function(slide) {
    if (!slide) return;

    slide.querySelectorAll(".mixed-first-item").forEach(function(item) {
      item.classList.toggle(
        "mixed-first-item-sub-hidden",
        !!item.querySelector(".mixed-sub-hide.visible")
      );
      item.classList.toggle(
        "mixed-first-item-synthesis",
        !!item.querySelector(".mixed-synthesis-reveal.visible")
      );
    });
  };

  const syncMixedEvidenceSlideState = function(slide) {
    if (!slide || !slide.classList.contains("mixed-evidence-slide")) return;

    if (slide.querySelector(".mixed-regions-reveal.fragment.visible")) {
      slide.dataset.mixedRegions = "1";
    } else {
      delete slide.dataset.mixedRegions;
    }
  };

  const syncDefinitionsCollageSlideState = function(slide) {
    if (!slide || !slide.classList.contains("definitions-collage-slide")) return;

    const wrap = slide.querySelector(".definitions-collage-wrap");
    if (!wrap) return;

    wrap.classList.toggle(
      "definitions-key-reveal-active",
      !!slide.querySelector(".definitions-key-reveal.visible")
    );
  };

  const syncDefinitionsCombinedPanelWidth = function(slide) {
    if (!slide || !slide.classList.contains("definitions-combined-slide")) return;

    const align = slide.querySelector(".def-combined-populism-align");
    const sizer = slide.querySelector(".def-combined-books-sizer");
    if (!align || !sizer) return;

    const applyWidth = function() {
      const width = sizer.scrollWidth || sizer.offsetWidth;
      if (width > 0) {
        align.style.setProperty("--def-populism-panel-width", width + "px");
      }
    };

    applyWidth();
    sizer.querySelectorAll("img").forEach(function(img) {
      if (img.complete) return;
      img.addEventListener("load", applyWidth, { once: true });
    });
  };

  const syncDefinitionsCombinedSlideState = function(slide) {
    if (!slide || !slide.classList.contains("definitions-combined-slide")) return;

    syncDefinitionsCombinedPanelWidth(slide);

    const books = slide.querySelector(".def-combined-books.fragment");
    if (books && books.classList.contains("current-fragment")) {
      slide.dataset.defBooksSolo = "1";
    } else {
      delete slide.dataset.defBooksSolo;
    }
  };

  const syncSpeechAffectedSlideState = function(slide) {
    if (!slide || !slide.classList.contains("speech-affected-slide")) return;

    slide.classList.toggle(
      "speech-affected-top-visible",
      !!slide.querySelector(".speech-affected-text-list > li.fragment.visible")
    );
  };

  const syncSwapSupersedeInContainer = function(container, itemSelector) {
    if (!container) return;

    const items = container.querySelectorAll(itemSelector);
    let lastVisible = null;

    items.forEach(function(item) {
      if (item.classList.contains("visible")) {
        lastVisible = item;
      }
    });

    items.forEach(function(item) {
      item.classList.toggle(
        "swap-superseded",
        item.classList.contains("visible") && item !== lastVisible
      );
    });
  };

  const syncSwapSupersedeContainers = function(root, containerSelector, itemSelector) {
    if (!root) return;

    root.querySelectorAll(containerSelector).forEach(function(container) {
      syncSwapSupersedeInContainer(container, itemSelector);
    });
  };

  const syncTrainingLabelersSlideState = function(slide) {
    if (!slide || !slide.classList.contains("training-labelers-slide")) return;

    const stage = slide.querySelector(".training-labelers-right-stage");
    if (!stage) return;

    stage.classList.toggle(
      "training-labelers-ab-active",
      !!stage.querySelector(".llm-judge-ab-swap.fragment.visible")
    );

    slide.classList.toggle(
      "training-labelers-judge-focus",
      !!slide.querySelector('.training-labelers-fifth-swap-item.fragment[data-fragment-index="12"].visible')
    );

    slide.classList.toggle(
      "training-labelers-agree-visible",
      !!slide.querySelector(".training-labelers-b-agree.visible")
    );

    syncSwapSupersedeContainers(
      slide,
      ".training-labelers-fifth-swap",
      ".training-labelers-fifth-swap-item.fragment"
    );
    syncSwapSupersedeContainers(
      slide,
      ".training-labelers-diagram-swap",
      ".training-labelers-diagram-swap-item.fragment"
    );
  };

  const syncPipelineResultsSlideState = function(slide) {
    if (!slide || !slide.classList.contains("pipeline-results-slide")) return;

    const bottom = slide.querySelector(".pipeline-results-bottom");
    if (!bottom) return;

    bottom.classList.toggle(
      "pipeline-results-bottom-active",
      !!bottom.querySelector(".fragment.visible")
    );
  };

  const syncPastTechPipelinePocketHeights = function(slide) {
    if (!slide || !slide.classList.contains("past-tech-pipeline-slide")) return;

    const pockets = Array.from(slide.querySelectorAll(".past-tech-pipeline-col-pocket")).filter(function(pocket) {
      if (!pocket.querySelector(".past-tech-pipeline-pocket-tags")) return false;

      const estimationItem = pocket.closest(".past-tech-pipeline-estimation-item");
      if (estimationItem && !estimationItem.classList.contains("visible")) return false;

      const col = pocket.closest(".past-tech-pipeline-col.fragment");
      if (col && !col.classList.contains("visible")) return false;

      return pocket.offsetParent !== null;
    });

    if (pockets.length < 2) return;

    let lockedHeight = parseFloat(slide.dataset.pastTechPocketHeight || "");
    if (!Number.isFinite(lockedHeight) || lockedHeight <= 0) {
      const featuresPocket = slide.querySelector(".past-tech-pipeline-features .past-tech-pipeline-col-pocket");
      const measureTargets = featuresPocket ? [featuresPocket] : pockets;
      lockedHeight = measureTargets.reduce(function(max, pocket) {
        return Math.max(max, Math.ceil(pocket.getBoundingClientRect().height));
      }, 0);
      if (lockedHeight <= 0) return;
      slide.dataset.pastTechPocketHeight = String(lockedHeight);
    }

    pockets.forEach(function(pocket) {
      pocket.style.minHeight = lockedHeight + "px";
    });
  };

  const resetPastTechPipelinePocketHeights = function(slide) {
    if (!slide || !slide.classList.contains("past-tech-pipeline-slide")) return;
    delete slide.dataset.pastTechPocketHeight;
    slide.querySelectorAll(".past-tech-pipeline-col-pocket").forEach(function(pocket) {
      pocket.style.minHeight = "";
    });
  };

  const schedulePastTechPipelineLayout = function(slide) {
    if (!slide || !slide.classList.contains("past-tech-pipeline-slide")) return;
    requestAnimationFrame(function() {
      requestAnimationFrame(function() {
        syncPastTechPipelinePocketHeights(slide);
      });
    });
  };

  const syncPastTechPipelineSlideState = function(slide) {
    if (!slide || !slide.classList.contains("past-tech-pipeline-slide")) return;

    const ledeVisible = !!slide.querySelector(".past-tech-pipeline-lede.fragment.visible");
    const mainVisible = !!slide.querySelector(
      ".past-tech-pipeline-heading-item.fragment.visible, .past-tech-pipeline-col.fragment.visible"
    );

    if (mainVisible) {
      slide.dataset.pipelinePhase = "main";
    } else if (ledeVisible) {
      slide.dataset.pipelinePhase = "lede";
    } else {
      delete slide.dataset.pipelinePhase;
    }

    syncSwapSupersedeContainers(
      slide,
      ".past-tech-pipeline-heading-swap",
      ".past-tech-pipeline-heading-item.fragment"
    );
    syncSwapSupersedeContainers(
      slide,
      ".past-tech-pipeline-estimation-swap",
      ".past-tech-pipeline-estimation-item.fragment"
    );

    slide.querySelectorAll(".past-tech-pipeline-col-pocket").forEach(function(pocket) {
      pocket.classList.toggle(
        "past-tech-pipeline-col-pocket--tagged",
        !!pocket.querySelector(".past-tech-pipeline-pocket-tags")
      );
    });

    if (!slide.querySelector(".past-tech-pipeline-col.past-tech-pipeline-estimation.fragment.visible")) {
      resetPastTechPipelinePocketHeights(slide);
      return;
    }

    schedulePastTechPipelineLayout(slide);
  };

  const syncDocumentEmbeddersSlideState = function(slide) {
    if (!slide || !slide.classList.contains("document-embedders-slide")) return;

    if (slide.querySelector(".document-embedders-g-panel.visible")) {
      slide.dataset.docEmbG = "1";
    } else {
      delete slide.dataset.docEmbG;
    }

    slide.querySelectorAll(".document-embedders-right > .fragment.fade-out").forEach(function(fragment) {
      fragment.classList.toggle(
        "embed-fadeout-idle",
        !fragment.classList.contains("visible") && !fragment.querySelector(".fragment.visible")
      );
    });
  };

  const syncDefinitionsAttributionSlideState = function(slide) {
    if (!slide || !slide.classList.contains("definitions-attribution-slide")) return;

    slide.querySelectorAll(".definitions-footer-slot").forEach(function(slot) {
      const hasContent =
        !!slot.querySelector(".fragment.visible") ||
        !!slot.querySelector(".definitions-footer-carry");

      slot.classList.toggle("definitions-footer-placeholder", !hasContent);
    });
  };

  const syncRobustnessSlideState = function(slide) {
    if (!slide || !slide.classList.contains("robustness-slide")) return;

    slide.querySelectorAll(".robustness-figure-frame").forEach(function(frame) {
      syncSwapSupersedeInContainer(frame, ".robustness-figure-swap.fragment");
    });
  };

  const syncPastTechniquesSlideState = function(slide) {
    if (!slide || !slide.classList.contains("past-techniques-slide")) return;

    if (slide.querySelector(".past-tech-box.fragment.visible")) {
      slide.dataset.pastTechBoxes = "1";
    } else {
      delete slide.dataset.pastTechBoxes;
    }

    slide.querySelectorAll(".past-tech-columns .past-tech-box").forEach(function(box) {
      if (box.classList.contains("visible")) {
        box.dataset.pastTechBullets = "1";
      } else {
        delete box.dataset.pastTechBullets;
      }
    });
  };

  const syncDemandEntrySlideState = function(slide) {
    if (!slide || !slide.classList.contains("demand-entry-slide")) return;

    if (slide.querySelector(".demand-entry-regions.fragment.visible")) {
      slide.dataset.demandEntryRegions = "1";
    } else {
      delete slide.dataset.demandEntryRegions;
    }
  };

  const syncFragmentSlideStates = function(slide) {
    syncTwfeSlideState(slide);
    syncEffectSizesSlideState(slide);
    syncSpilloverSlideState(slide);
    syncPcbdSlideState(slide);
    syncLandtagExtractionSlideState(slide);
    syncDefinitionsRadicalRightSlideState(slide);
    syncDefinitionsCollageSlideState(slide);
    syncDefinitionsCombinedSlideState(slide);
    syncLossFunctionSlideState(slide);
    syncMainstreamResponsesSlideState(slide);
    syncPlaceboSlideState(slide);
    syncTreatmentTimingSlideState(slide);
    syncWhyStudyLandtageSlideState(slide);
    syncChanceTimingSlideState(slide);
    syncAfdRadicalSlideState(slide);
    syncAfdEvidenceCollageSlideState(slide);
    syncMixedFirstItemState(slide);
    syncMixedEvidenceSlideState(slide);
    syncTrainingLabelersSlideState(slide);
    syncSpeechAffectedSlideState(slide);
    syncPipelineResultsSlideState(slide);
    syncPastTechniquesSlideState(slide);
    syncPastTechPipelineSlideState(slide);
    syncDocumentEmbeddersSlideState(slide);
    syncDefinitionsAttributionSlideState(slide);
    syncRobustnessSlideState(slide);
    syncDemandEntrySlideState(slide);
    syncResultsMainColumnHighlight(slide);
    syncDeckWideRevealState(slide);
  };

  const syncAllFragmentSlideStates = function() {
    document.querySelectorAll(
      ".twfe-slide, .effect-sizes-slide, .spillover-slide, .pcbd-slide, " +
      ".landtag-extraction-slide, .definitions-collage-slide, .definitions-radical-right-slide, .definitions-combined-slide, " +
      ".mainstream-responses-slide, .placebo-slide, .treatment-timing-slide, " +
      ".why-study-landtage-slide, .chance-timing-slide, .afd-radical-slide, .workflow-slide, .afd-evidence-collage-slide, " +
      ".training-labelers-slide, .speech-affected-slide, .news-intro-slide, .pipeline-results-slide, " +
      ".past-techniques-slide, .past-tech-pipeline-slide, .document-embedders-slide, " +
      ".definitions-attribution-slide, .robustness-slide, .demand-entry-slide, .mixed-evidence-slide, " +
      ".results-main-slide"
    ).forEach(syncFragmentSlideStates);

    const lossBody = document.querySelector("section .loss-function-body");
    if (lossBody) syncLossFunctionSlideState(lossBody.closest("section"));

    const mixedSlide = document.querySelector(".mixed-first-item");
    if (mixedSlide) {
      const mixedSection = mixedSlide.closest("section");
      syncMixedFirstItemState(mixedSection);
      syncMixedEvidenceSlideState(mixedSection);
    }

    syncDeckWideRevealState(
      typeof Reveal.getCurrentSlide === "function" ? Reveal.getCurrentSlide() : null
    );
  };

  const refreshEventStudySlide = function(slide) {
    if (!slide || !slide.classList.contains("event-study-slide")) return;
    return typesetEventStudySlide(slide).then(function() {
      syncEventStudyHighlights(slide);
    });
  };

  let definitionsLayoutBusy = false;

  const layoutDefinitionsCollage = function(slide) {
    if (!slide || !slide.classList.contains("definitions-collage-slide")) return;
    if (definitionsLayoutBusy) return;

    const wrap = slide.querySelector(".definitions-collage-wrap");
    if (!wrap) return;

    const source = wrap.querySelector(".definitions-terms-source");
    const container = wrap.querySelector(".definitions-collage");
    if (!source || !container) return;
    if (container.dataset.definitionsReady === "1") return;

    definitionsLayoutBusy = true;

    const maxHeight = wrap.clientHeight;
    if (maxHeight <= 0) {
      definitionsLayoutBusy = false;
      return;
    }

    const lineWidth = Math.floor(wrap.clientWidth);
    if (lineWidth <= 0) {
      definitionsLayoutBusy = false;
      return;
    }
    const packWidth = Math.floor(lineWidth * 0.88);

    const terms = (source.value || source.textContent).trim().split(/\n+/).map(function(line) {
      line = line.trim();
      if (!line) return null;
      const key = line.endsWith("%");
      const text = key ? line.slice(0, -1).trim() : line;
      return { text: text, key: key };
    }).filter(Boolean);

    if (!terms.length) {
      definitionsLayoutBusy = false;
      return;
    }

    const measure = document.createElement("div");
    measure.className = "definitions-measure-lines";
    measure.style.width = lineWidth + "px";
    wrap.appendChild(measure);

    const setMeasureFont = function(rem) {
      measure.style.fontSize = rem + "rem";
      measure.style.lineHeight = "1.48";
    };

    const createKeyTermElement = function(text) {
      const termEl = document.createElement("span");
      termEl.className = "definitions-line-term definitions-key";

      const strut = document.createElement("span");
      strut.className = "definitions-key-strut";
      strut.setAttribute("aria-hidden", "true");
      strut.textContent = text;

      const label = document.createElement("span");
      label.className = "definitions-key-text";
      label.textContent = text;

      termEl.appendChild(strut);
      termEl.appendChild(label);
      return termEl;
    };

    const measureTermWidth = function(text, isKey) {
      const el = isKey ? createKeyTermElement(text) : document.createElement("span");
      if (!isKey) {
        el.className = "definitions-line-term";
        el.textContent = text;
      }
      measure.appendChild(el);
      const width = el.offsetWidth;
      measure.removeChild(el);
      return width;
    };

    const measureSepMin = function() {
      const el = document.createElement("span");
      el.className = "definitions-line-sep-min";
      el.innerHTML = '<span class="definitions-line-dot">·</span>';
      measure.appendChild(el);
      const width = el.offsetWidth;
      measure.removeChild(el);
      return width;
    };

    const buildLines = function(sepMin) {
      const lines = [];
      let current = [];
      let currentWidth = 0;

      terms.forEach(function(term) {
        const termWidth = measureTermWidth(term.text, term.key);
        const addWidth = current.length ? sepMin + termWidth : termWidth;

        if (current.length && currentWidth + addWidth > packWidth) {
          lines.push(current);
          current = [{ term: term, width: termWidth }];
          currentWidth = termWidth;
        } else {
          current.push({ term: term, width: termWidth });
          currentWidth += addWidth;
        }
      });

      if (current.length) lines.push(current);
      return lines;
    };

    const renderLines = function(target, lines, sepMin) {
      target.innerHTML = "";

      lines.forEach(function(line, lineIndex) {
        const naturalWidth = line.reduce(function(sum, item, i) {
          return sum + item.width + (i > 0 ? sepMin : 0);
        }, 0);
        const isLast = lineIndex === lines.length - 1;
        const ragged = isLast && naturalWidth < lineWidth * 0.72;

        const lineEl = document.createElement("div");
        lineEl.className = "definitions-line" + (ragged ? " definitions-line-ragged" : "");

        line.forEach(function(item, i) {
          if (i > 0) {
            const sep = document.createElement("span");
            sep.className = "definitions-line-sep";
            sep.innerHTML = '<span class="definitions-line-dot">·</span>';
            lineEl.appendChild(sep);
          }

          const termEl = item.term.key
            ? createKeyTermElement(item.term.text)
            : document.createElement("span");
          if (!item.term.key) {
            termEl.className = "definitions-line-term";
            termEl.textContent = item.term.text;
          }
          lineEl.appendChild(termEl);
        });

        target.appendChild(lineEl);
      });
    };

    const minFont = 2.0;
    const maxFont = 3.75;
    const fontStep = 0.05;

    const probeFont = function(fontRem) {
      setMeasureFont(fontRem);
      const sepMin = measureSepMin();
      const lines = buildLines(sepMin);
      renderLines(measure, lines, sepMin);
      return {
        fits: measure.scrollHeight <= maxHeight,
        lines: lines,
        sepMin: sepMin
      };
    };

    // Fit is monotone in font size, so binary-search the largest step that
    // fits instead of scanning every step (each probe forces ~1 reflow/term).
    let bestFont = minFont;
    let best = null;
    let lo = 0;
    let hi = Math.round((maxFont - minFont) / fontStep);

    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const fontRem = Math.round((minFont + mid * fontStep) * 100) / 100;
      const probe = probeFont(fontRem);
      if (probe.fits) {
        bestFont = fontRem;
        best = probe;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }

    measure.remove();

    if (!best) {
      definitionsLayoutBusy = false;
      return;
    }

    container.style.setProperty("--definitions-font-size", bestFont + "rem");
    renderLines(container, best.lines, best.sepMin);
    container.dataset.definitionsReady = "1";
    definitionsLayoutBusy = false;
  };

  const scheduleDefinitionsLayout = function(slide, tries) {
    if (!slide || !slide.classList.contains("definitions-collage-slide")) return;
    requestAnimationFrame(function() {
      const wrap = slide.querySelector(".definitions-collage-wrap");
      const attempt = tries || 0;
      if (wrap && (wrap.clientHeight <= 0 || wrap.clientWidth <= 0) && attempt < 8) {
        scheduleDefinitionsLayout(slide, attempt + 1);
        return;
      }
      layoutDefinitionsCollage(slide);
    });
  };

  const placeRowMarkerOverlay = function(wrap, row, overlay, opts) {
    const table = (row && row.closest && row.closest("table")) || wrap.querySelector("table");
    if (!table) return;

    overlay.classList.remove(
      "marker-yellow",
      "marker-orange",
      "marker-pink",
      "marker-blue",
      "marker-cyan",
      "marker-red"
    );
    const markerColor = row.style.getPropertyValue("--marker-color");
    if (markerColor) {
      overlay.style.setProperty("--marker-color", markerColor);
    } else {
      overlay.style.removeProperty("--marker-color");
      overlay.classList.add(
        ["marker-yellow", "marker-orange", "marker-pink", "marker-blue", "marker-cyan", "marker-red"]
          .find(function(colorClass) { return row.classList.contains(colorClass); }) || "marker-yellow"
      );
    }

    // Use table layout coordinates rather than viewport rects.
    // getBoundingClientRect breaks under Reveal's slide scale transform.
    overlay.style.left = table.offsetLeft + "px";
    overlay.style.top = row.offsetTop + "px";
    overlay.style.width = table.clientWidth + "px";
    overlay.style.height = row.offsetHeight + "px";

    if (opts && opts.repositionOnly) {
      overlay.classList.add("visible");
      return;
    }

    overlay.classList.remove("visible");
    void overlay.offsetHeight;
    overlay.classList.add("visible");
  };

  const syncResultsMainColumnHighlight = function(slide) {
    if (!slide || !slide.classList.contains("results-main-slide")) return;

    if (slide.querySelector(".results-main-phase-members.fragment.visible")) {
      slide.dataset.resultsMembers = "1";
    } else {
      delete slide.dataset.resultsMembers;
    }

    const wrap = slide.querySelector(".results-main-phase-parties .results-main-table-wrap");
    if (!wrap) return;

    wrap.querySelectorAll(".col-marker-overlay").forEach(function(overlay) {
      overlay.remove();
    });

    let colSelector = null;
    let markerClass = null;
    if (slide.querySelector(".results-main-hl-linke.current-fragment")) {
      colSelector = ".results-col-linke";
      markerClass = "marker-red";
    } else if (slide.querySelector(".results-main-hl-cdu.current-fragment")) {
      colSelector = ".results-col-cdu";
      markerClass = "marker-blue";
    } else if (slide.querySelector(".results-main-hl-fdp.current-fragment")) {
      colSelector = ".results-col-fdp";
      markerClass = "marker-yellow";
    }
    if (!colSelector) return;

    const table = wrap.querySelector("table");
    if (!table) return;

    const cells = table.querySelectorAll(colSelector);
    if (!cells.length) return;

    const first = cells[0];
    const last = cells[cells.length - 1];
    // Prefer offset coordinates (same as row markers) so Reveal's slide
    // scale does not skew vertical placement.
    const left = table.offsetLeft + first.offsetLeft;
    const top = table.offsetTop + first.offsetTop;
    const width = first.offsetWidth;
    const height = last.offsetTop + last.offsetHeight - first.offsetTop;
    if (!(width > 0) || !(height > 0)) return;

    const overlay = document.createElement("div");
    overlay.className = "col-marker-overlay marker-highlight " + markerClass;
    wrap.insertBefore(overlay, table);

    overlay.style.left = left + "px";
    overlay.style.top = top + "px";
    overlay.style.width = width + "px";
    overlay.style.height = height + "px";

    overlay.classList.remove("visible");
    void overlay.offsetHeight;
    overlay.classList.add("visible");
  };

  const getFaceValidityActiveGroup = function(slide) {
    if (!slide || !slide.querySelector(".face-validity-table-wrap")) return null;
    const fragmentIndex = Reveal.getIndices().f;
    if (fragmentIndex >= 2) return "linke";
    if (fragmentIndex >= 1) return "rrp";
    return null;
  };

  const syncEmbeddingModelsRowHighlightOverlay = function(triggerEl) {
    if (!triggerEl || !triggerEl.classList) return;
    const wrap = triggerEl.closest(".embedding-models-table-wrap");
    if (!wrap) return;

    const row = wrap.querySelector("tr.embedding-models-row-highlight");
    if (!row) return;

    let overlay = wrap.querySelector(".row-marker-overlay");
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.className = "row-marker-overlay marker-highlight";
      wrap.appendChild(overlay);
    }

    placeRowMarkerOverlay(wrap, row, overlay);
  };

  const syncFaceValidityHighlights = function(slide) {
    if (!slide || !slide.querySelector(".face-validity-table-wrap")) return;

    slide.querySelectorAll(".face-validity-table-wrap .row-marker-overlay").forEach(function(overlay) {
      overlay.remove();
    });

    const activeGroup = getFaceValidityActiveGroup(slide);
    if (!activeGroup) return;

    slide.querySelectorAll(
      'tr.face-validity-row-highlight[data-highlight-group="' + activeGroup + '"]'
    ).forEach(function(row) {
      const wrap = row.closest(".face-validity-table-wrap");
      if (!wrap) return;
      const overlay = document.createElement("div");
      overlay.className = "row-marker-overlay marker-highlight";
      wrap.appendChild(overlay);
      placeRowMarkerOverlay(wrap, row, overlay);
    });
  };

  const refreshFaceValiditySlide = function(slide) {
    if (!slide || !slide.querySelector(".face-validity-table-wrap")) return;
    syncFaceValidityHighlights(slide);
  };

  // Row highlights driven by the slide's current fragment index rather than by a
  // trigger fragment, so several tables on one slide can light up independently.
  // Per-row data-highlight-fragment overrides the wrap default. Existing overlays
  // are left in place so later rows can light up without replaying the wipe.
  const syncCondensedRowHighlights = function(slide, force) {
    if (!slide || !slide.querySelector(".condensed-row-highlight-wrap")) return;

    const fragmentIndex = Reveal.getIndices().f;

    slide.querySelectorAll(".condensed-row-highlight-wrap").forEach(function(wrap) {
      const wrapShowAt = parseInt(wrap.getAttribute("data-highlight-fragment"), 10);
      const wrapUntil = parseInt(wrap.getAttribute("data-highlight-until"), 10);

      wrap.querySelectorAll("tr.condensed-row-highlight").forEach(function(row, i) {
        const rowShowAt = parseInt(row.getAttribute("data-highlight-fragment"), 10);
        const rowUntil = parseInt(row.getAttribute("data-highlight-until"), 10);
        const showAt = !isNaN(rowShowAt) ? rowShowAt : wrapShowAt;
        const until = !isNaN(rowUntil) ? rowUntil : wrapUntil;
        const shouldShow =
          !isNaN(showAt) &&
          fragmentIndex >= showAt &&
          (isNaN(until) || fragmentIndex < until);
        const overlayId = "condensed-hl-" + i;
        let overlay = wrap.querySelector(
          '.row-marker-overlay[data-highlight-row="' + overlayId + '"]'
        );

        if (shouldShow && !overlay) {
          overlay = document.createElement("div");
          overlay.className = "row-marker-overlay marker-highlight";
          overlay.dataset.highlightRow = overlayId;
          wrap.appendChild(overlay);
          placeRowMarkerOverlay(wrap, row, overlay);
        } else if (!shouldShow && overlay) {
          overlay.remove();
        } else if (shouldShow && overlay && force) {
          placeRowMarkerOverlay(wrap, row, overlay, { repositionOnly: true });
        }
      });
    });
  };

  const layoutEffectSizesEq = function(slide) {
    if (!slide || !slide.classList.contains("effect-sizes-slide")) return;

    const root = slide.querySelector(".effect-sizes-eq-live");
    if (!root) return;

    const slot = root.querySelector('[class*="effect-sizes-slot"]');
    const num = root.querySelector('[class*="effect-sizes-num"]');
    const frac = root.querySelector(".effect-sizes-p2-frac");
    const tail = root.querySelector(".effect-sizes-p2-tail");
    if (!slot || !num || !frac || !tail) return;

    const slotBox = localBoxWithin(slot, root);
    const numBox = localBoxWithin(num, root);
    if (!(slotBox.width > 0) || !(numBox.width > 0) || !(numBox.height > 0)) return;

    // Bar spans the digit width; sits below the digits with clear gap to 0.048.
    const gap = Math.max(4, numBox.height * 0.22);
    frac.style.left = numBox.left + "px";
    frac.style.width = numBox.width + "px";
    frac.style.top = (numBox.top + numBox.height + gap) + "px";

    // "= 61%" to the right of the full underbrace slot (not the bare digits).
    tail.style.left = (slotBox.left + slotBox.width + Math.max(6, numBox.width * 0.12)) + "px";
    const mid = numBox.top + numBox.height / 2;
    const tailH = tail.offsetHeight || numBox.height;
    tail.style.top = Math.max(0, mid - tailH / 2) + "px";
  };

  const refreshEffectSizesSlide = function(slide) {
    if (!slide || !slide.classList.contains("effect-sizes-slide")) return;
    syncEffectSizesSlideState(slide);
    layoutEffectSizesEq(slide);
    requestAnimationFrame(function() {
      layoutEffectSizesEq(slide);
    });
  };

  Reveal.on("fragmentshown", function(event) {
    const slide = Reveal.getCurrentSlide();
    syncFragmentSlideStates(slide);
    refreshPipelineSlide(slide);
    typesetGoalsContributionsSlide(slide);
    refreshEventStudySlide(slide);
    refreshEffectSizesSlide(slide);
    if (event.fragment && event.fragment.classList.contains("definitions-collage")) {
      scheduleDefinitionsLayout(slide);
    }

    const shownFragments = event.fragments || (event.fragment ? [event.fragment] : []);
    shownFragments.forEach(function(fragment) {
      if (fragment.classList.contains("afd-portrait-swap")) {
        beginAfdLuckeXHold(fragment.closest("section.afd-radical-slide"));
      }
    });

    shownFragments.forEach(function(fragment) {
      if (fragment.classList.contains("embedding-models-row-highlight-trigger")) {
        // Defer so same-index label swaps (e.g. NN variations → NN3) settle first.
        requestAnimationFrame(function() {
          syncEmbeddingModelsRowHighlightOverlay(fragment);
        });
      }
    });

    if (slide && slide.querySelector(".face-validity-table-wrap")) {
      refreshFaceValiditySlide(slide);
    }

    syncCondensedRowHighlights(slide);
  });

  Reveal.on("fragmenthidden", function(event) {
    const slide = Reveal.getCurrentSlide();
    syncPipelineSlideState(slide);
    syncFragmentSlideStates(slide);
    syncEventStudyHighlights(slide);
    refreshEffectSizesSlide(slide);

    const hiddenFragments = event.fragments || (event.fragment ? [event.fragment] : []);
    hiddenFragments.forEach(function(fragment) {
      if (!fragment.classList.contains("embedding-models-row-highlight-trigger")) return;
      const wrap = fragment.closest(".embedding-models-table-wrap");
      wrap && wrap.querySelector(".row-marker-overlay") && wrap.querySelector(".row-marker-overlay").remove();
    });

    if (slide && slide.querySelector(".face-validity-table-wrap")) {
      refreshFaceValiditySlide(slide);
    }

    syncCondensedRowHighlights(slide);
  });

  const preloadSpilloverMaps = function(root) {
    if (!root) return;
    const scope = root.classList && root.classList.contains("spillover-slide")
      ? root
      : root.querySelector && root.querySelector(".spillover-slide");
    if (!scope) return;

    scope.querySelectorAll(".spillover-map-crop img").forEach(function(img) {
      const url = img.getAttribute("src");
      if (!url || img.dataset.spilloverReady === "1") return;

      const loader = new Image();
      const markReady = function() {
        img.dataset.spilloverReady = "1";
      };

      loader.onload = function() {
        if (loader.decode) {
          loader.decode().then(markReady).catch(markReady);
        } else {
          markReady();
        }
      };
      loader.onerror = markReady;
      loader.src = url;
    });
  };

  Reveal.on("fragmentshown", function(event) {
    if (event.slide && event.slide.classList.contains("spillover-slide")) {
      preloadSpilloverMaps(event.slide);
    }
  });

  Reveal.on("ready", function() {
    syncAllFragmentSlideStates();
    refreshPipelineSlide(document.querySelector(".data-pipeline-slide"));
    typesetGoalsContributionsSlide(document.querySelector(".goals-contributions-slide"));
    refreshEventStudySlide(document.querySelector(".event-study-slide"));
    refreshEffectSizesSlide(document.querySelector(".effect-sizes-slide"));
    const slide = document.querySelector(".definitions-collage-slide");
    if (slide) scheduleDefinitionsLayout(slide);
    preloadSpilloverMaps(document);
  });

  Reveal.on("slidechanged", function(event) {
    if (event.previousSlide && event.previousSlide.classList.contains("afd-evidence-collage-slide")) {
      clearAfdEvidenceCollageArtifacts(event.previousSlide);
      if (typeof Reveal.layout === "function") {
        requestAnimationFrame(function() {
          Reveal.layout();
        });
      }
    }
    if (event.previousSlide && event.previousSlide.classList.contains("past-tech-pipeline-slide")) {
      resetPastTechPipelinePocketHeights(event.previousSlide);
    }
    syncFragmentSlideStates(event.currentSlide);
    refreshPipelineSlide(event.currentSlide);
    typesetGoalsContributionsSlide(event.currentSlide);
    refreshEventStudySlide(event.currentSlide);
    refreshEffectSizesSlide(event.currentSlide);
    scheduleDefinitionsLayout(event.currentSlide);
    preloadSpilloverMaps(event.currentSlide);
    refreshFaceValiditySlide(event.currentSlide);
    syncCondensedRowHighlights(event.currentSlide);
  });

  Reveal.on("resize", function() {
    const slide = Reveal.getCurrentSlide();
    syncPipelineGivenLossHighlights(slide);
    refreshFaceValiditySlide(slide);
    syncCondensedRowHighlights(slide, true);
    refreshEffectSizesSlide(slide);
  });

  let definitionsLayoutTimer;
  let pipelineLayoutTimer;
  window.addEventListener("resize", function() {
    clearTimeout(definitionsLayoutTimer);
    definitionsLayoutTimer = setTimeout(function() {
      const slide = Reveal.getCurrentSlide();
      if (!slide || !slide.classList.contains("definitions-collage-slide")) return;
      const container = slide.querySelector(".definitions-collage");
      if (!container || !container.classList.contains("visible")) return;
      delete container.dataset.definitionsReady;
      container.innerHTML = "";
      scheduleDefinitionsLayout(slide);
    }, 120);

    clearTimeout(pipelineLayoutTimer);
    pipelineLayoutTimer = setTimeout(function() {
      syncPipelineGivenLossHighlights(Reveal.getCurrentSlide());
    }, 120);
  });

  let slideImageLightboxReady = false;

  const initSlideImageLightbox = function() {
    if (slideImageLightboxReady) return;
    slideImageLightboxReady = true;

    let overlay = document.querySelector(".slide-image-lightbox-overlay");
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.className = "slide-image-lightbox-overlay";
      overlay.hidden = true;

      const windowEl = document.createElement("div");
      windowEl.className = "slide-image-lightbox-window";
      windowEl.setAttribute("role", "dialog");
      windowEl.setAttribute("aria-modal", "true");

      const lightboxMedia = document.createElement("div");
      lightboxMedia.className = "slide-image-lightbox-media";

      const lightboxImgEl = document.createElement("img");
      lightboxImgEl.alt = "";
      lightboxMedia.appendChild(lightboxImgEl);
      windowEl.appendChild(lightboxMedia);
      overlay.appendChild(windowEl);
      document.body.appendChild(overlay);

      const clearLightboxOverlays = function() {
        lightboxMedia.classList.remove("has-ep-overlay");
        lightboxMedia.style.width = "";
        lightboxMedia.style.height = "";
        lightboxMedia.querySelectorAll(".afd-ev-ep-highlight, .afd-ev-ep-badge").forEach(function(el) {
          el.remove();
        });
      };

      const closeLightbox = function() {
        overlay.hidden = true;
        lightboxImgEl.removeAttribute("src");
        clearLightboxOverlays();
        document.body.classList.remove("slide-image-lightbox-open");
      };

      overlay.addEventListener("click", closeLightbox);

      document.addEventListener("keydown", function(event) {
        if (event.key === "Escape" && !overlay.hidden) {
          event.stopImmediatePropagation();
          closeLightbox();
        }
      }, true);
    }

    const lightboxMedia = overlay.querySelector(".slide-image-lightbox-media");
    const lightboxImg = lightboxMedia.querySelector("img");

    const syncEpLightboxOverlay = function() {
      if (!lightboxMedia.classList.contains("has-ep-overlay")) return;
      if (!lightboxImg.complete || !lightboxImg.naturalWidth) return;
      lightboxMedia.style.width = lightboxImg.offsetWidth + "px";
      lightboxMedia.style.height = lightboxImg.offsetHeight + "px";
    };

    const clearLightboxOverlays = function() {
      lightboxMedia.classList.remove("has-ep-overlay");
      lightboxMedia.style.width = "";
      lightboxMedia.style.height = "";
      lightboxMedia.querySelectorAll(".afd-ev-ep-highlight, .afd-ev-ep-badge").forEach(function(el) {
        el.remove();
      });
    };

    const openLightbox = function(img) {
      clearLightboxOverlays();
      lightboxImg.src = img.currentSrc || img.src;
      lightboxImg.alt = img.alt || "";

      const chart = img.closest(".afd-ev-ep-chart");
      if (chart) {
        lightboxMedia.classList.add("has-ep-overlay");
        const highlight = chart.querySelector(".afd-ev-ep-highlight");
        const badgeTemplate = chart.querySelector("template.afd-ev-ep-badge-lightbox");
        const patriotsHighlightTemplate = chart.querySelector("template.afd-ev-ep-patriots-lightbox");
        const patriotsBadgeTemplate = chart.querySelector("template.afd-ev-ep-badge-patriots-lightbox");
        if (highlight) {
          lightboxMedia.appendChild(highlight.cloneNode(true));
        }
        if (patriotsHighlightTemplate) {
          lightboxMedia.appendChild(patriotsHighlightTemplate.content.cloneNode(true));
        }
        if (badgeTemplate) {
          lightboxMedia.appendChild(badgeTemplate.content.cloneNode(true));
        }
        if (patriotsBadgeTemplate) {
          lightboxMedia.appendChild(patriotsBadgeTemplate.content.cloneNode(true));
        }

        const onEpImageReady = function() {
          requestAnimationFrame(function() {
            requestAnimationFrame(syncEpLightboxOverlay);
          });
        };
        if (lightboxImg.complete) {
          onEpImageReady();
        } else {
          lightboxImg.addEventListener("load", onEpImageReady, { once: true });
        }
      }

      overlay.hidden = false;
      document.body.classList.add("slide-image-lightbox-open");
    };

    const bindLightboxImages = function(root) {
      (root || document).querySelectorAll("img.slide-image-lightbox").forEach(function(img) {
        if (img.dataset.lightboxBound === "1") return;
        img.dataset.lightboxBound = "1";
        img.addEventListener("click", function(event) {
          event.preventDefault();
          event.stopPropagation();
          openLightbox(img);
        });
      });
    };

    bindLightboxImages();
    Reveal.on("slidechanged", function(event) {
      bindLightboxImages(event.currentSlide);
    });
  };

  initSlideImageLightbox();
  Reveal.on("ready", initSlideImageLightbox);

  // Workaround for a Safari bug where parts of already-rendered MathJax
  // equations occasionally get mangled after the page is backgrounded.
  // Re-render only connected items on the current slide; a full
  // document.rerender() would abort on stale items (from innerHTML
  // rebuilds) and blank out all math.
  const repairCurrentSlideMath = function() {
    if (typeof MathJax === "undefined" || !MathJax.startup) return;
    if (typeof Reveal === "undefined" || !Reveal.getCurrentSlide) return;

    const slide = Reveal.getCurrentSlide();
    if (!slide || !slide.querySelector("mjx-container")) return;

    MathJax.startup.promise = MathJax.startup.promise
      .then(function() {
        const doc = MathJax.startup.document;
        if (!doc || typeof doc.getMathItemsWithin !== "function") return;

        const items = doc.getMathItemsWithin([slide]).filter(function(item) {
          const node = item.typesetRoot || (item.start && item.start.node);
          return node && node.isConnected;
        });
        if (!items.length) return;

        const run = function() {
          items.forEach(function(item) {
            item.rerender(doc);
          });
        };
        // handleRetriesFor supports MathJax's async retry mechanism
        // (e.g. lazy-loaded extensions); fall back to a direct call.
        const core = MathJax._ && MathJax._.mathjax && MathJax._.mathjax.mathjax;
        return core && core.handleRetriesFor ? core.handleRetriesFor(run) : run();
      })
      .then(function() {
        // rerender() replaces mjx-container, discarding the overlays and
        // measured offsets that the equation highlights hang off of.
        requestAnimationFrame(function() {
          syncPipelineGivenLossHighlights(slide);
          layoutEffectSizesEq(slide);
        });
      })
      .catch(function() {});
  };

  Reveal.addKeyBinding(
    { keyCode: 186, key: ";", description: "Re-render math" },
    function(event) {
      if (event && typeof event.preventDefault === "function") {
        event.preventDefault();
      }
      repairCurrentSlideMath();
    }
  );

  // Safari often mangles CHTML glyphs when switching away and back;
  // re-run the same repair automatically. Debounce so overlapping triggers
  // (visibilitychange + focus, or a burst of fragment clicks) don't stack.
  let repairMathTimer = null;
  const scheduleRepairCurrentSlideMath = function(delayMs) {
    if (repairMathTimer != null) clearTimeout(repairMathTimer);
    repairMathTimer = setTimeout(function() {
      repairMathTimer = null;
      repairCurrentSlideMath();
    }, delayMs == null ? 50 : delayMs);
  };

  document.addEventListener("visibilitychange", function() {
    if (document.visibilityState === "visible") scheduleRepairCurrentSlideMath();
  });
  // Cmd-Tabbing to another app leaves the page visibilityState "visible", so
  // visibilitychange never fires for the most common way of leaving the deck.
  window.addEventListener("focus", function() {
    scheduleRepairCurrentSlideMath();
  });
  window.addEventListener("pageshow", function(event) {
    // Cover bfcache restores; ordinary loads are a no-op once math is fine.
    if (event.persisted) scheduleRepairCurrentSlideMath();
  });

  // Fragment repaints inside reveal's scaled layer corrupt glyphs too, but only
  // on WebKit, so the extra rerender churn is not imposed on other browsers.
  const isWebKitSafari =
    /^((?!chrome|chromium|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent);

  if (isWebKitSafari) {
    const repairAfterFragmentChange = function() {
      scheduleRepairCurrentSlideMath(250);
    };
    Reveal.on("fragmentshown", repairAfterFragmentChange);
    Reveal.on("fragmenthidden", repairAfterFragmentChange);
    Reveal.on("slidechanged", repairAfterFragmentChange);
  }

  document.addEventListener("keydown", function(event) {
    if (event.defaultPrevented) return;
    if (event.key !== "z" && event.key !== "Z") return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    const target = event.target;
    if (target) {
      const tag = target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable) return;
    }

    const slide = Reveal.getCurrentSlide();
    if (!slide) return;

    let swap = null;
    if (slide.classList.contains("why-study-landtage-slide")) {
      swap = slide.querySelector(".why-study-landtage-timing-swap.fragment.visible");
    } else if (slide.classList.contains("treatment-timing-slide")) {
      swap = slide.querySelector(".treatment-timing-figure-swap.fragment.visible");
    }
    if (!swap) return;

    const img = swap.querySelector("img.treatment-timing-dose-img");
    if (!img) return;

    const baseSrc = img.dataset.timingSrc || "assets/figures/treatment_timing.png";
    const rygSrc = img.dataset.timingRygSrc || "assets/figures/treatment_timing_ryg.png";
    const current = img.getAttribute("src") || "";
    const nextSrc = current.indexOf("treatment_timing_ryg.png") !== -1 ? baseSrc : rygSrc;
    img.src = nextSrc;

    const overlay = document.querySelector(".slide-image-lightbox-overlay");
    if (overlay && !overlay.hidden) {
      const lightboxImg = overlay.querySelector(".slide-image-lightbox-media > img");
      if (lightboxImg) {
        const lbSrc = lightboxImg.getAttribute("src") || "";
        if (
          lbSrc.indexOf("treatment_timing_ryg.png") !== -1 ||
          /treatment_timing\.png(?:$|\?)/.test(lbSrc)
        ) {
          lightboxImg.src = nextSrc;
        }
      }
    }

    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
});

(function () {
  "use strict";

  if (typeof Reveal === "undefined") return;

  const quoteCard = function (slide) {
    return slide && slide.querySelector(":scope > .afd-ev-quote");
  };

  const captureAfdEvidenceQuotes = function (slide) {
    if (!slide || slide._afdQuoteCycle) return slide && slide._afdQuoteCycle;
    const card = quoteCard(slide);
    if (!card) return null;

    const photo = card.querySelector(".afd-ev-quote-photo");
    const text = card.querySelector(".afd-ev-quote-text");
    const attr = card.querySelector(".afd-ev-quote-attr");
    if (!photo || !text || !attr) return null;

    const lueth = {
      photo: photo.getAttribute("src"),
      alt: photo.getAttribute("alt") || "",
      attr: attr.innerHTML,
      html: text.innerHTML,
      objectPosition: photo.style.objectPosition || ""
    };

    const alts = Array.prototype.map.call(
      slide.querySelectorAll(".afd-ev-quote-alt"),
      function (tpl) {
        return {
          photo: tpl.getAttribute("data-photo") || "",
          alt: tpl.getAttribute("data-alt") || "",
          attr: tpl.getAttribute("data-attr") || "",
          html: tpl.innerHTML.trim(),
          objectPosition: tpl.getAttribute("data-object-position") || "center top"
        };
      }
    );

    slide._afdQuoteCycle = [lueth].concat(alts);
    slide._afdQuoteIdx = 0;
    return slide._afdQuoteCycle;
  };

  const applyAfdEvidenceQuote = function (slide, idx) {
    const quotes = captureAfdEvidenceQuotes(slide);
    if (!quotes || !quotes.length) return;

    const n = quotes.length;
    idx = ((idx % n) + n) % n;
    const q = quotes[idx];
    const card = quoteCard(slide);
    const photo = card.querySelector(".afd-ev-quote-photo");
    const text = card.querySelector(".afd-ev-quote-text");
    const attr = card.querySelector(".afd-ev-quote-attr");
    if (!photo || !text || !attr) return;

    slide._afdQuoteIdx = idx;
    card.dataset.afdQuoteIdx = String(idx);

    photo.setAttribute("src", q.photo);
    photo.setAttribute("alt", q.alt);
    photo.style.objectPosition = q.objectPosition || "";
    attr.innerHTML = q.attr;
    text.innerHTML = q.html;
    text.classList.toggle("afd-ev-quote-static", idx !== 0);
  };

  const resetAfdEvidenceQuote = function (slide) {
    if (!slide || !slide.classList.contains("afd-evidence-collage-slide")) return;
    if (!slide._afdQuoteCycle) captureAfdEvidenceQuotes(slide);
    if ((slide._afdQuoteIdx || 0) === 0) return;
    applyAfdEvidenceQuote(slide, 0);
  };

  const advanceAfdEvidenceQuote = function (slide) {
    const quotes = captureAfdEvidenceQuotes(slide);
    if (!quotes || quotes.length < 2) return;
    applyAfdEvidenceQuote(slide, (slide._afdQuoteIdx || 0) + 1);
  };

  const preloadAfdEvidenceQuotePhotos = function () {
    document.querySelectorAll("section.afd-evidence-collage-slide").forEach(function (slide) {
      const quotes = captureAfdEvidenceQuotes(slide);
      if (!quotes) return;
      quotes.forEach(function (q) {
        if (!q.photo) return;
        const img = new Image();
        img.src = q.photo;
      });
    });
  };

  document.addEventListener(
    "keydown",
    function (event) {
      if (event.defaultPrevented) return;
      if (event.key !== "z" && event.key !== "Z") return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      const target = event.target;
      if (target) {
        const tag = target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable) return;
      }

      const slide = Reveal.getCurrentSlide();
      if (!slide || !slide.classList.contains("afd-evidence-collage-slide")) return;

      const card = slide.querySelector(":scope > .afd-ev-quote.fragment.visible");
      if (!card) return;
      const quoteText = card.querySelector(".afd-ev-quote-text.fragment.visible");
      if (!quoteText) return;

      event.preventDefault();
      event.stopImmediatePropagation();
      advanceAfdEvidenceQuote(slide);
    },
    true
  );

  Reveal.on("ready", preloadAfdEvidenceQuotePhotos);

  Reveal.on("fragmenthidden", function () {
    const slide = Reveal.getCurrentSlide();
    resetAfdEvidenceQuote(slide);
  });

  Reveal.on("slidechanged", function (event) {
    if (event.previousSlide) resetAfdEvidenceQuote(event.previousSlide);
    if (event.currentSlide) resetAfdEvidenceQuote(event.currentSlide);
  });
})();

(function () {
  "use strict";

  if (typeof Reveal === "undefined") return;

  const isUncounted = function(slide) {
    return !slide || slide.getAttribute("data-visibility") === "uncounted";
  };

  const countedSlides = function() {
    return Reveal.getSlides().filter(function(slide) {
      return !isUncounted(slide) && !slide.classList.contains("stack");
    });
  };

  const extrasCutoff = function() {
    return document.getElementById("extras");
  };

  const isExtraSlide = function(slide) {
    const extras = extrasCutoff();
    if (!extras || !slide || slide === extras) return false;
    return !!(extras.compareDocumentPosition(slide) & Node.DOCUMENT_POSITION_FOLLOWING);
  };

  const slideNumberFor = function(slide) {
    const extras = extrasCutoff();
    const counted = countedSlides();
    const mainCount = extras
      ? counted.filter(function(s) {
          return !!(extras.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_PRECEDING);
        }).length
      : counted.length;
    const current = Reveal.getSlidePastCount(slide) + (isUncounted(slide) ? 0 : 1);
    const denom = isExtraSlide(slide) ? counted.length : mainCount;
    return [current, "/", denom];
  };

  const installSplitSlideNumbers = function() {
    Reveal.configure({ slideNumber: slideNumberFor });
  };

  if (typeof Reveal.isReady === "function" && Reveal.isReady()) {
    installSplitSlideNumbers();
  } else {
    Reveal.on("ready", installSplitSlideNumbers);
  }
})();

(function () {
  "use strict";

  if (typeof Reveal === "undefined") return;

  const forgetVerticalResume = function() {
    document.querySelectorAll(".slides > section.stack").forEach(function(stack) {
      stack.setAttribute("data-previous-indexv", "0");
    });
  };

  const installLinearStackEntry = function() {
    const origNext = Reveal.next.bind(Reveal);

    Reveal.next = function(opts) {
      opts = opts || {};
      if (!opts.skipFragments) {
        const fragments = Reveal.availableFragments();
        if (fragments && fragments.next) return origNext(opts);
      }
      const routes = Reveal.availableRoutes();
      if (routes.down) return origNext(opts);
      if (routes.right) {
        Reveal.slide(Reveal.getIndices().h + 1, 0);
        return;
      }
      return origNext(opts);
    };

    forgetVerticalResume();
    Reveal.on("slidechanged", forgetVerticalResume);
  };

  if (typeof Reveal.isReady === "function" && Reveal.isReady()) {
    installLinearStackEntry();
  } else {
    Reveal.on("ready", installLinearStackEntry);
  }
})();

(function () {
  "use strict";

  function installCustomJumpToSlide() {
    let jumpOrigin = null;
    // Single-slot return target: set when a jump (other than "b") completes.
    let backSlide = null;
    let overlay = null;
    let input = null;

    const parseJumpQuery = function (query) {
      query = (query || "").trim();
      if (!query) return null;

      if (/^b$/i.test(query)) {
        return backSlide;
      }

      if (query === "0") {
        const titleSlide = document.getElementById("title-slide") || Reveal.getSlides()[0];
        if (titleSlide) return Reveal.getIndices(titleSlide);
      }

      if (/^\d+$/.test(query)) {
        const n = parseInt(query, 10);
        const counted = Reveal.getSlides().filter(function(slide) {
          return slide.dataset.visibility !== "uncounted" &&
            !slide.classList.contains("stack");
        });
        const targetSlide = counted[n - 1];
        if (targetSlide) return Reveal.getIndices(targetSlide);
      }

      if (/^\d+\.\d+$/.test(query)) {
        query = query.replace(".", "/");
      }

      let indices = Reveal.location.getIndicesFromHash(query, { oneBasedIndex: true });
      if (!indices && /\S+/i.test(query) && query.length > 1) {
        const regex = new RegExp("\\b" + query.trim() + "\\b", "i");
        const targetSlide = Reveal.getSlides().find(function (slide) {
          return regex.test(slide.innerText);
        });
        if (targetSlide) indices = Reveal.getIndices(targetSlide);
      }
      return indices;
    };

    const hideOverlay = function () {
      if (!overlay || !overlay.parentNode) return;
      overlay.remove();
      if (input) input.value = "";
    };

    const showOverlay = function () {
      if (!overlay) {
        overlay = document.createElement("div");
        overlay.className = "jump-to-slide";

        input = document.createElement("input");
        input.type = "text";
        input.className = "jump-to-slide-input";
        input.placeholder = "Jump to slide (b = back)";
        overlay.appendChild(input);

        input.addEventListener("keydown", function (event) {
          if (event.key === "Enter") {
            event.preventDefault();
            event.stopImmediatePropagation();
            const query = (input.value || "").trim();
            const indices = parseJumpQuery(query);
            if (indices) {
              // Remember origin for a later "b" jump; don't overwrite when using "b".
              if (!/^b$/i.test(query) && jumpOrigin) {
                backSlide = jumpOrigin;
              }
              Reveal.slide(indices.h, indices.v, indices.f);
            }
            hideOverlay();
          } else if (event.key === "Escape") {
            event.preventDefault();
            event.stopImmediatePropagation();
            if (jumpOrigin) {
              Reveal.slide(jumpOrigin.h, jumpOrigin.v, jumpOrigin.f);
            }
            hideOverlay();
          }
        });

        input.addEventListener("blur", function () {
          setTimeout(hideOverlay, 1);
        });
      }

      jumpOrigin = Reveal.getIndices();
      Reveal.getRevealElement().appendChild(overlay);
      input.value = "";
      input.focus();
      input.select();
    };

    const indicesForHashHref = function (href) {
      const hash = (href || "").replace(/^#/, "");
      if (!hash) return null;

      // Deck links are usually #/slide-id (optionally with /v/f).
      const idMatch = hash.match(/^\/?([^/?#]+)/);
      if (idMatch && !/^\d+$/.test(idMatch[1])) {
        const el = document.getElementById(idMatch[1]);
        if (el) return Reveal.getIndices(el);
      }

      return Reveal.location.getIndicesFromHash(hash, { oneBasedIndex: true }) ||
        Reveal.location.getIndicesFromHash(hash.replace(/^\//, ""), { oneBasedIndex: true });
    };

    // In-deck link clicks set back memory; keyboard navigation does not.
    Reveal.getRevealElement().addEventListener(
      "click",
      function (event) {
        if (event.button !== 0) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const anchor = event.target.closest && event.target.closest("a[href^='#']");
        if (!anchor) return;

        const href = anchor.getAttribute("href");
        if (!href || href === "#" || href === "#/") return;

        const dest = indicesForHashHref(href);
        if (!dest) return;

        const current = Reveal.getIndices();
        if (dest.h === current.h && dest.v === current.v) return;

        backSlide = current;
      },
      true
    );

    Reveal.addKeyBinding(
      { keyCode: 71, key: "G", description: "Jump to slide" },
      function (event) {
        if (event && typeof event.preventDefault === "function") {
          event.preventDefault();
        }
        if (overlay && overlay.parentNode) {
          hideOverlay();
        } else {
          showOverlay();
        }
      }
    );

    Reveal.on("slidechanged", hideOverlay);
  }

  if (typeof Reveal === "undefined") return;

  if (typeof Reveal.isReady === "function" && Reveal.isReady()) {
    installCustomJumpToSlide();
  } else {
    Reveal.on("ready", installCustomJumpToSlide);
  }
})();

(function () {
  "use strict";

  if (typeof Reveal === "undefined") return;

  const CHAT_CPS_SLOW = 42;
  const CHAT_CPS_FAST = 110;
  const CHAT_PLACEHOLDER = "Ask anything";
  // Typewriter paints on a fixed cadence (not every display frame) to avoid
  // layout thrash from scrollHeight / text mutation on every rAF.
  const CHAT_TICK_MS = 32;
  const CHAT_SCROLL_MS = 120;

  const CHAT_QUESTIONS = [
    "I have no idea how to label lengthy speech texts as exhibiting a complex social science concept or not. I have too much data to hire human coders. Help, I'm giving a job talk RIGHT NOW!",
    "Wait, can LLMs even produce probabilities? How do I even use an LLM for something like this?"
  ];

  // Each answer is { paragraphs: string[], italics?: string[], thinkMs?: number }.
  // Mark highlight spans in paragraph strings with [[hl]]...[[/hl]].
  // thinkMs is the throbber duration before that answer (default 0).
  const CHAT_ANSWERS = [
    {
      thinkMs: 1500,
      italics: ["Political Analysis"],
      paragraphs: [
        "[[hl]]Large language models (LLMs) are increasingly used to classify complex concepts in long-form texts[[/hl]] and can often achieve human-level\u2014and in some settings, superhuman\u2014accuracy relative to expert coders.",
        "There is now a substantial methodological literature supporting this approach. Several published studies have evaluated LLMs as text annotators and found high agreement with human coders, including articles in Political Analysis that examine the use of LLMs for political text classification, zero-shot and few-shot coding, and other annotation tasks."
      ]
    },
    {
      thinkMs: 500,
      paragraphs: [
        "A common approach is to use the LLM as an annotator: it labels the text data according to the concept of interest, leveraging its strong performance on complex semantic classification tasks. They cannot directly produce a probabilistic estimate of the underlying construct being measured.",
        "The labels can then be used to train [[hl]]a conventional statistical or machine learning model that learns the mapping from text to labels[[/hl]]. Because these models are explicitly designed for probabilistic prediction, they can produce well-calibrated probabilities, support uncertainty quantification, and integrate naturally into standard inferential workflows. ",
        "The document can be [[hl]]represented using modern document embeddings[[/hl]], which encode the semantic content of an entire text into a dense numerical vector that can be used as input to the model. Embeddings provide a rich feature representation that captures meaning rather than just word counts, allowing downstream models to learn more complex decision boundaries."
      ]
    }
  ];

  if (CHAT_QUESTIONS.length !== CHAT_ANSWERS.length) {
    throw new Error("CHAT_QUESTIONS and CHAT_ANSWERS must be the same length");
  }

  const state = {
    active: false,
    running: false,
    complete: false,
    generation: 0,
    timers: [],
    tickId: 0,
    scrollPending: false,
    lastScrollAt: 0,
    slide: null,
    home: null,
    scrollEl: null
  };

  const isForwardNavKey = function (event) {
    if (event.metaKey || event.ctrlKey || event.altKey) return false;
    const key = event.key;
    return (
      key === " " ||
      key === "Spacebar" ||
      key === "ArrowRight" ||
      key === "ArrowDown" ||
      key === "PageDown" ||
      key === "Enter" ||
      key === "n" ||
      key === "N" ||
      key === "l" ||
      key === "L"
    );
  };

  const clearAsync = function () {
    state.timers.forEach(function (id) {
      clearTimeout(id);
    });
    state.timers = [];
    if (state.tickId) {
      clearTimeout(state.tickId);
      state.tickId = 0;
    }
    state.scrollPending = false;
  };

  const sleep = function (ms, generation) {
    if (ms <= 0) {
      return Promise.resolve(generation === state.generation);
    }
    return new Promise(function (resolve) {
      const id = setTimeout(function () {
        resolve(generation === state.generation);
      }, ms);
      state.timers.push(id);
    });
  };

  const stillCurrent = function (generation) {
    return generation === state.generation && state.active;
  };

  const findOverlay = function (slide) {
    return (
      document.querySelector("body > .past-tech-chat-overlay") ||
      (slide && slide.querySelector(".past-tech-chat-overlay")) ||
      document.querySelector(".past-tech-chat-overlay")
    );
  };

  const getParts = function (slide) {
    const overlay = findOverlay(slide || state.slide);
    if (!overlay) return null;
    return {
      overlay: overlay,
      modal: overlay.querySelector(".past-tech-chat-modal"),
      greeting: overlay.querySelector(".past-tech-chat-greeting"),
      scroll: overlay.querySelector(".past-tech-chat-scroll"),
      disclaimer: overlay.querySelector(".past-tech-chat-disclaimer"),
      composer: overlay.querySelector(".past-tech-chat-composer"),
      composerText: overlay.querySelector(".past-tech-chat-composer-text")
    };
  };

  const scrollChat = function (force) {
    const el = state.scrollEl;
    if (!el) return;
    const now = performance.now();
    if (!force && now - state.lastScrollAt < CHAT_SCROLL_MS) {
      if (state.scrollPending) return;
      state.scrollPending = true;
      const wait = Math.max(0, CHAT_SCROLL_MS - (now - state.lastScrollAt));
      const id = setTimeout(function () {
        state.scrollPending = false;
        scrollChat(true);
      }, wait);
      state.timers.push(id);
      return;
    }
    state.lastScrollAt = now;
    state.scrollPending = false;
    el.scrollTop = el.scrollHeight;
  };

  const mountOverlay = function (slide) {
    const parts = getParts(slide);
    if (!parts) return null;
    if (!state.home) {
      state.home = parts.overlay.parentNode;
    }
    if (parts.overlay.parentNode !== document.body) {
      document.body.appendChild(parts.overlay);
    }
    state.scrollEl = parts.scroll;
    document.body.classList.add("past-tech-chat-open");
    return parts;
  };

  const unmountOverlay = function () {
    document.body.classList.remove("past-tech-chat-open");
    const overlay = findOverlay(state.slide);
    if (overlay && state.home && overlay.parentNode !== state.home) {
      state.home.appendChild(overlay);
    }
    state.home = null;
    state.scrollEl = null;
  };

  const resetComposer = function (parts, showPlaceholder) {
    if (!parts || !parts.composer || !parts.composerText) return;
    parts.composerText.textContent = showPlaceholder ? CHAT_PLACEHOLDER : "";
    parts.composerText.classList.toggle("is-placeholder", !!showPlaceholder);
    if (showPlaceholder) {
      parts.composer.hidden = false;
    }
  };

  const hideComposer = function (parts) {
    if (!parts || !parts.composer) return;
    parts.composer.hidden = true;
  };

  const showDisclaimer = function (parts) {
    if (!parts || !parts.disclaimer) return;
    parts.disclaimer.hidden = false;
  };

  const hideDisclaimer = function (parts) {
    if (!parts || !parts.disclaimer) return;
    parts.disclaimer.hidden = true;
  };

  const enterWelcome = function (parts) {
    if (!parts || !parts.modal) return;
    parts.modal.classList.add("past-tech-chat-modal--welcome");
  };

  const exitWelcome = function (parts) {
    if (!parts || !parts.modal) return;
    parts.modal.classList.remove("past-tech-chat-modal--welcome");
  };

  const resetChatDom = function () {
    const parts = getParts(state.slide);
    if (!parts) {
      unmountOverlay();
      return;
    }
    parts.scroll.innerHTML = "";
    resetComposer(parts, false);
    hideComposer(parts);
    hideDisclaimer(parts);
    enterWelcome(parts);
    parts.overlay.hidden = true;
    unmountOverlay();
  };

  const abortChat = function () {
    state.generation += 1;
    clearAsync();
    state.running = false;
    state.complete = false;
    state.active = false;
    resetChatDom();
    state.slide = null;
  };

  const closeAndAdvance = function () {
    const slide = state.slide;
    abortChat();
    if (slide && Reveal.getCurrentSlide() === slide) {
      Reveal.next();
    }
  };

  // Wall-clock typewriter with layout reservation: full text is in the flow
  // immediately (pending = transparent), and we only move the reveal boundary.
  // That keeps line wraps stable so words don't jump mid-type.
  const typewriteUnits = function (units, generation, cps) {
    return new Promise(function (resolve) {
      if (!units.length) {
        resolve(stillCurrent(generation));
        return;
      }
      const rate = cps || CHAT_CPS_FAST;
      const total = units.reduce(function (n, unit) {
        return n + unit.text.length;
      }, 0);
      if (!total) {
        resolve(stillCurrent(generation));
        return;
      }

      const start = performance.now();
      let shown = 0;

      const paint = function (count) {
        let remaining = count;
        for (let i = 0; i < units.length; i += 1) {
          const unit = units[i];
          const n = Math.min(unit.text.length, Math.max(0, remaining));
          unit.on.textContent = unit.text.slice(0, n);
          unit.off.textContent = unit.text.slice(n);
          remaining -= n;
        }
      };

      const finish = function (ok) {
        state.tickId = 0;
        resolve(ok);
      };

      const tick = function () {
        state.tickId = 0;
        if (!stillCurrent(generation)) {
          finish(false);
          return;
        }

        const elapsed = performance.now() - start;
        const target = Math.min(total, Math.floor((elapsed / 1000) * rate));
        if (target > shown) {
          paint(target);
          shown = target;
          scrollChat(shown >= total);
        }

        if (shown >= total) {
          paint(total);
          finish(stillCurrent(generation));
          return;
        }

        state.tickId = setTimeout(tick, CHAT_TICK_MS);
      };

      state.tickId = setTimeout(tick, 0);
    });
  };

  const makeTypewriterUnit = function (parent, text, asEm) {
    const host = document.createElement(asEm ? "em" : "span");
    host.className = asEm ? "past-tech-chat-em" : "past-tech-chat-tw";
    const on = document.createElement("span");
    on.className = "past-tech-chat-tw-on";
    const off = document.createElement("span");
    off.className = "past-tech-chat-tw-off";
    off.textContent = text;
    host.appendChild(on);
    host.appendChild(off);
    parent.appendChild(host);
    return { on: on, off: off, text: text };
  };

  const typewritePlain = function (el, text, generation, cps) {
    // Growing text (no layout reservation) — used for the ask box so it
    // doesn't prematurely expand to the full question height.
    return new Promise(function (resolve) {
      if (!text) {
        resolve(stillCurrent(generation));
        return;
      }
      const rate = cps || CHAT_CPS_FAST;
      const start = performance.now();
      let shown = 0;

      let targetNode;
      if (el.nodeType === Node.TEXT_NODE) {
        targetNode = el;
        targetNode.data = "";
      } else {
        el.textContent = "";
        targetNode = document.createTextNode("");
        el.appendChild(targetNode);
      }

      const finish = function (ok) {
        state.tickId = 0;
        resolve(ok);
      };

      const tick = function () {
        state.tickId = 0;
        if (!stillCurrent(generation)) {
          finish(false);
          return;
        }

        const elapsed = performance.now() - start;
        const target = Math.min(text.length, Math.floor((elapsed / 1000) * rate));
        if (target > shown) {
          targetNode.data = text.slice(0, target);
          shown = target;
          scrollChat(shown >= text.length);
        }

        if (shown >= text.length) {
          targetNode.data = text;
          finish(stillCurrent(generation));
          return;
        }

        state.tickId = setTimeout(tick, CHAT_TICK_MS);
      };

      state.tickId = setTimeout(tick, 0);
    });
  };

  const typewriteIntoComposer = async function (parts, text, generation, cps) {
    if (!parts || !parts.composerText) return false;
    parts.composer.hidden = false;
    parts.composerText.classList.remove("is-placeholder");
    parts.composerText.textContent = "";
    return typewritePlain(parts.composerText, text, generation, cps);
  };

  const appendUserBubble = function (parts, text) {
    const bubble = document.createElement("div");
    bubble.className = "past-tech-chat-user";
    bubble.textContent = text;
    parts.scroll.appendChild(bubble);
    scrollChat(true);
    return bubble;
  };

  const appendAssistantShell = function (parts) {
    const wrap = document.createElement("div");
    wrap.className = "past-tech-chat-assistant";
    parts.scroll.appendChild(wrap);
    scrollChat(true);
    return wrap;
  };

  const splitHighlightSegments = function (raw) {
    const segments = [];
    const re = /\[\[hl\]\]([\s\S]*?)\[\[\/hl\]\]/g;
    let last = 0;
    let match;
    while ((match = re.exec(raw))) {
      if (match.index > last) {
        segments.push({ hl: false, text: raw.slice(last, match.index) });
      }
      segments.push({ hl: true, text: match[1] });
      last = match.index + match[0].length;
    }
    if (last < raw.length) {
      segments.push({ hl: false, text: raw.slice(last) });
    }
    if (!segments.length && raw) {
      segments.push({ hl: false, text: raw });
    }
    return segments;
  };

  const splitItalicSegments = function (text, italicPhrases) {
    const phrases = italicPhrases || [];
    const segments = [];
    let remaining = text;
    while (remaining.length) {
      let nextIdx = Infinity;
      let nextPhrase = null;
      for (let j = 0; j < phrases.length; j += 1) {
        const phrase = phrases[j];
        const idx = remaining.indexOf(phrase);
        if (idx !== -1 && idx < nextIdx) {
          nextIdx = idx;
          nextPhrase = phrase;
        }
      }
      if (nextPhrase && nextIdx === 0) {
        segments.push({ em: true, text: nextPhrase });
        remaining = remaining.slice(nextPhrase.length);
      } else if (nextPhrase) {
        segments.push({ em: false, text: remaining.slice(0, nextIdx) });
        remaining = remaining.slice(nextIdx);
      } else {
        segments.push({ em: false, text: remaining });
        remaining = "";
      }
    }
    return segments;
  };

  const typewriteParagraphs = async function (wrap, paragraphs, generation, italics, cps) {
    const rate = cps || CHAT_CPS_FAST;
    for (let p = 0; p < paragraphs.length; p += 1) {
      if (!stillCurrent(generation)) return false;
      const para = document.createElement("p");
      wrap.appendChild(para);

      // Build the full paragraph (with transparent pending text) before revealing,
      // so wrapping matches the final layout from the first frame.
      const units = [];
      const segments = splitHighlightSegments(paragraphs[p] || "");
      for (let s = 0; s < segments.length; s += 1) {
        const segment = segments[s];
        if (!segment.text) continue;
        let parent = para;
        if (segment.hl) {
          const mark = document.createElement("span");
          mark.className = "marker-highlight marker-yellow past-tech-chat-hl";
          para.appendChild(mark);
          parent = mark;
        }
        const italicSegs = splitItalicSegments(segment.text, italics);
        for (let i = 0; i < italicSegs.length; i += 1) {
          const sub = italicSegs[i];
          if (!sub.text) continue;
          units.push(makeTypewriterUnit(parent, sub.text, sub.em));
        }
      }

      scrollChat(true);
      if (!(await typewriteUnits(units, generation, rate))) return false;
      scrollChat(true);
    }
    return stillCurrent(generation);
  };

  const activateHighlights = async function (root, generation) {
    if (!root) return stillCurrent(generation);
    const marks = root.querySelectorAll(".past-tech-chat-hl:not(.visible)");
    if (!marks.length) return stillCurrent(generation);
    marks.forEach(function (el) {
      void el.offsetWidth;
      el.classList.add("visible");
    });
    scrollChat(true);
    // Match marker transition (0.7s) plus a short beat before the next question.
    if (!(await sleep(850, generation))) return false;
    return stillCurrent(generation);
  };

  const showThinking = async function (parts, ms, generation) {
    if (ms <= 0) return stillCurrent(generation);
    const row = document.createElement("div");
    row.className = "past-tech-chat-thinking";
    const pulse = document.createElement("span");
    pulse.className = "past-tech-chat-pulse";
    pulse.setAttribute("aria-hidden", "true");
    row.appendChild(pulse);
    parts.scroll.appendChild(row);
    scrollChat(true);
    const ok = await sleep(ms, generation);
    if (row.parentNode) row.parentNode.removeChild(row);
    return ok && stillCurrent(generation);
  };

  const runTurn = async function (parts, turnIndex, generation) {
    const question = CHAT_QUESTIONS[turnIndex];
    const answer = CHAT_ANSWERS[turnIndex];
    const qCps = turnIndex === 0 ? CHAT_CPS_SLOW : CHAT_CPS_FAST;
    const thinkMs = typeof answer.thinkMs === "number" ? answer.thinkMs : 0;

    // Composer is already visible after the previous answer (shown before highlight).
    if (turnIndex > 0) {
      if (!(await sleep(350, generation))) return false;
    }

    if (!(await typewriteIntoComposer(parts, question, generation, qCps))) {
      return false;
    }
    if (!(await sleep(turnIndex === 0 ? 400 : 250, generation))) return false;

    hideComposer(parts);
    if (turnIndex === 0) {
      exitWelcome(parts);
    }
    appendUserBubble(parts, question);

    if (!(await showThinking(parts, thinkMs, generation))) return false;

    const assistant = appendAssistantShell(parts);
    if (
      !(await typewriteParagraphs(
        assistant,
        answer.paragraphs || [],
        generation,
        answer.italics || [],
        CHAT_CPS_FAST
      ))
    ) {
      return false;
    }

    // Ask box returns first, then the marker wipe runs over the new reply.
    resetComposer(parts, true);
    // After the first answer, show the fixed disclaimer above the composer
    // (visible before the second question starts typing).
    if (turnIndex === 0) {
      showDisclaimer(parts);
    }
    scrollChat(true);
    if (!(await sleep(200, generation))) return false;
    if (!(await activateHighlights(assistant, generation))) return false;
    return true;
  };

  const runSequence = async function (slide, generation) {
    const parts = mountOverlay(slide);
    if (!parts) return;

    state.running = true;
    state.complete = false;
    state.lastScrollAt = 0;

    enterWelcome(parts);
    parts.scroll.innerHTML = "";
    hideDisclaimer(parts);
    resetComposer(parts, true);
    parts.overlay.hidden = false;

    if (!(await sleep(350, generation))) return;

    for (let i = 0; i < CHAT_QUESTIONS.length; i += 1) {
      if (!(await runTurn(parts, i, generation))) return;
    }

    if (!stillCurrent(generation)) return;
    resetComposer(parts, true);
    scrollChat(true);
    state.running = false;
    state.complete = true;
  };

  const openChat = function (slide) {
    if (!slide || !slide.classList.contains("past-techniques-slide")) return;
    if (!findOverlay(slide)) return;

    state.generation += 1;
    clearAsync();
    const generation = state.generation;
    state.slide = slide;
    state.active = true;
    state.running = false;
    state.complete = false;

    const parts = mountOverlay(slide);
    if (!parts) return;
    parts.scroll.innerHTML = "";
    enterWelcome(parts);
    hideDisclaimer(parts);
    resetComposer(parts, false);
    hideComposer(parts);

    runSequence(slide, generation);
  };

  const onFragmentShown = function (event) {
    const fragment = event.fragment;
    if (!fragment || !fragment.classList.contains("past-tech-chat-trigger")) return;
    const slide =
      fragment.closest("section.past-techniques-slide") || Reveal.getCurrentSlide();
    openChat(slide);
  };

  const onFragmentHidden = function (event) {
    const fragment = event.fragment;
    if (!fragment || !fragment.classList.contains("past-tech-chat-trigger")) return;
    abortChat();
  };

  const onSlideChanged = function (event) {
    const prev = event.previousSlide;
    if (prev && prev.classList.contains("past-techniques-slide")) {
      if (state.active || state.running || (state.slide && state.slide === prev)) {
        abortChat();
      }
    }
  };

  document.addEventListener(
    "keydown",
    function (event) {
      if (!state.active) return;
      const slide = Reveal.getCurrentSlide();
      if (!slide || !slide.classList.contains("past-techniques-slide")) return;
      if (!isForwardNavKey(event)) return;

      const target = event.target;
      if (target) {
        const tag = target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable) return;
      }

      event.preventDefault();
      event.stopImmediatePropagation();
      closeAndAdvance();
    },
    true
  );

  document.addEventListener(
    "click",
    function (event) {
      if (!state.active) return;
      if (event.defaultPrevented) return;
      const slide = Reveal.getCurrentSlide();
      if (!slide || !slide.classList.contains("past-techniques-slide")) return;

      const target = event.target;
      if (
        target &&
        target.closest &&
        target.closest("a, button, input, textarea, .slide-menu, .slide-image-lightbox-overlay")
      ) {
        return;
      }

      event.preventDefault();
      event.stopImmediatePropagation();
      closeAndAdvance();
    },
    true
  );

  Reveal.on("fragmentshown", onFragmentShown);
  Reveal.on("fragmenthidden", onFragmentHidden);
  Reveal.on("slidechanged", onSlideChanged);
})();

(function () {
  if (typeof Reveal === "undefined") return;

  const INTERVAL_MS = 10000;
  const state = {
    index: 0,
    timerId: null,
    carousel: null,
    track: null,
    slides: [],
    bound: false
  };

  const isIsraelSlide = function (slide) {
    return !!(slide && slide.classList && slide.classList.contains("israel-rrp-slide"));
  };

  const stopTimer = function () {
    if (state.timerId == null) return;
    clearInterval(state.timerId);
    state.timerId = null;
  };

  const applyTransform = function () {
    if (!state.track) return;
    state.track.style.transform = "translateX(-" + state.index * 100 + "%)";
    state.slides.forEach(function (slide, i) {
      const active = i === state.index;
      slide.setAttribute("aria-hidden", active ? "false" : "true");
    });
  };

  const goTo = function (nextIndex, { restartTimer = true } = {}) {
    if (!state.slides.length) return;
    const n = state.slides.length;
    state.index = ((nextIndex % n) + n) % n;
    applyTransform();
    if (restartTimer) startTimer();
  };

  const startTimer = function () {
    stopTimer();
    if (!state.carousel) return;
    if (document.hidden) return;
    const slide = Reveal.getCurrentSlide();
    if (!isIsraelSlide(slide)) return;

    const ms = Number(state.carousel.dataset.intervalMs) || INTERVAL_MS;
    state.timerId = setInterval(function () {
      goTo(state.index + 1, { restartTimer: false });
    }, ms);
  };

  const syncCarouselHeight = function () {
    if (!state.carousel || !state.track) return;
    const viewport = state.carousel.querySelector(".israel-rrp-quote-viewport");
    if (!viewport) return;

    let maxH = 0;
    state.slides.forEach(function (slide) {
      const prev = slide.style.height;
      slide.style.height = "auto";
      maxH = Math.max(maxH, slide.offsetHeight);
      slide.style.height = prev;
    });
    if (maxH > 0) viewport.style.height = maxH + "px";
  };

  const bindCarousel = function (root) {
    if (!root || state.bound) return;
    state.carousel = root;
    state.track = root.querySelector(".israel-rrp-quote-track");
    state.slides = Array.prototype.slice.call(root.querySelectorAll(".israel-rrp-quote-slide"));
    if (!state.track || !state.slides.length) return;

    const prev = root.querySelector(".israel-rrp-quote-prev");
    const next = root.querySelector(".israel-rrp-quote-next");

    const onNav = function (delta, event) {
      event.preventDefault();
      event.stopPropagation();
      goTo(state.index + delta, { restartTimer: true });
      if (event.currentTarget && event.currentTarget.blur) event.currentTarget.blur();
    };

    if (prev) {
      prev.addEventListener("click", function (event) {
        onNav(-1, event);
      });
    }
    if (next) {
      next.addEventListener("click", function (event) {
        onNav(1, event);
      });
    }

    state.bound = true;
    state.index = 0;
    applyTransform();
    syncCarouselHeight();
  };

  const onSlideChanged = function (event) {
    if (isIsraelSlide(event.previousSlide) && !isIsraelSlide(event.currentSlide)) {
      stopTimer();
      return;
    }
    if (!isIsraelSlide(event.currentSlide)) {
      stopTimer();
      return;
    }
    const root = event.currentSlide.querySelector(".israel-rrp-quote-carousel");
    bindCarousel(root);
    syncCarouselHeight();
    startTimer();
  };

  const onVisibilityChange = function () {
    if (document.hidden) {
      stopTimer();
      return;
    }
    if (isIsraelSlide(Reveal.getCurrentSlide())) startTimer();
  };

  Reveal.on("ready", function (event) {
    const slide = event.currentSlide || Reveal.getCurrentSlide();
    if (!isIsraelSlide(slide)) return;
    const root = slide.querySelector(".israel-rrp-quote-carousel");
    bindCarousel(root);
    syncCarouselHeight();
    startTimer();
  });

  Reveal.on("slidechanged", onSlideChanged);
  Reveal.on("resize", function () {
    if (!isIsraelSlide(Reveal.getCurrentSlide())) return;
    syncCarouselHeight();
  });
  document.addEventListener("visibilitychange", onVisibilityChange);
})();
