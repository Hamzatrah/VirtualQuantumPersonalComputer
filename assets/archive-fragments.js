// Keep bookmarks into the former homepage working at their original fragments.
(() => {
  const archiveIds = new Set([
    "bridge-scale-theory",
    "bridgeScaleDefenseRadionics",
    "bridgeScaleElectronDiamond",
    "bridgeScaleTheory",
    "bridgeScaleTheoryTenet",
    "conceptualInterpretation",
    "conclusion",
    "controls",
    "die-output",
    "doubleGunExperiment",
    "ecdlpGeometricProof",
    "ecdlpSolution",
    "ecdlpSolutionDetailed",
    "ecdlpSolutionEnhanced",
    "enhancedTripleGunExperiment",
    "general-relativity",
    "image-container",
    "informationBeyondLight",
    "informationalEntanglement",
    "mathematicalModeling",
    "observerProofs",
    "quantum-mechanics",
    "quantumPhysicsSection",
    "scalarDivisionSection",
    "soulmatesEntanglement",
    "spookyInformationPaper",
    "tripleGunExperiment",
    "tripleScalarRatioP256",
    "updatedTripleGunExperiment",
    "waveform",
    "waveform-container",
  ]);

  function openArchivedSection() {
    const { hash, search } = window.location;
    if (!hash) return;

    let id;
    try {
      id = decodeURIComponent(hash.slice(1).split(":~:text=")[0]);
    } catch {
      return;
    }
    if (archiveIds.has(id)) {
      window.location.replace(`virtual-quantum-physics.html${search}${hash}`);
    }
  }

  openArchivedSection();
  window.addEventListener("hashchange", openArchivedSection);
})();
