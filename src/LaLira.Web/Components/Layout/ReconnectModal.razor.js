// Set up event handlers
const reconnectModal = document.getElementById("components-reconnect-modal");
reconnectModal.addEventListener("components-reconnect-state-changed", handleReconnectStateChanged);

const retryButton = document.getElementById("components-reconnect-button");
retryButton.addEventListener("click", retry);

const resumeButton = document.getElementById("components-resume-button");
resumeButton.addEventListener("click", resume);

// The logo (BrandMark) loops while a reconnect is under way and rests while the dialog waits for
// a click (failed, paused); brand-motion.js watches data-motion.
const mark = reconnectModal.querySelector("svg.brand-mark");
const setLooping = on => on ? mark?.setAttribute("data-motion", "loop") : mark?.removeAttribute("data-motion");

// Only reconnecting closes the dialog: Escape would leave a page that no longer works. closedby="none"
// stops Escape where the browser supports it; elsewhere (and when Chrome ignores preventDefault
// without a prior click) the dialog opens again at once.
let disconnected = false;
const hide = () => { disconnected = false; reconnectModal.close(); };
reconnectModal.addEventListener("cancel", event => event.preventDefault());
reconnectModal.addEventListener("close", () => disconnected ? reconnectModal.showModal() : setLooping(false));

function handleReconnectStateChanged(event) {
    setLooping(event.detail.state === "show" || event.detail.state === "retrying");
    if (event.detail.state === "show") {
        disconnected = true;
        reconnectModal.showModal();
    } else if (event.detail.state === "hide") {
        hide();
    } else if (event.detail.state === "failed") {
        document.addEventListener("visibilitychange", retryWhenDocumentBecomesVisible);
    } else if (event.detail.state === "rejected") {
        location.reload();
    }
}

async function retry() {
    document.removeEventListener("visibilitychange", retryWhenDocumentBecomesVisible);
    setLooping(true);

    try {
        // Reconnect will asynchronously return:
        // - true to mean success
        // - false to mean we reached the server, but it rejected the connection (e.g., unknown circuit ID)
        // - exception to mean we didn't reach the server (this can be sync or async)
        const successful = await Blazor.reconnect();
        if (!successful) {
            // We have been able to reach the server, but the circuit is no longer available.
            // We'll reload the page so the user can continue using the app as quickly as possible.
            const resumeSuccessful = await Blazor.resumeCircuit();
            if (!resumeSuccessful) {
                location.reload();
            } else {
                hide();
            }
        }
    } catch (err) {
        // We got an exception, server is currently unavailable
        setLooping(false);
        document.addEventListener("visibilitychange", retryWhenDocumentBecomesVisible);
    }
}

async function resume() {
    setLooping(true);
    try {
        const successful = await Blazor.resumeCircuit();
        if (!successful) {
            location.reload();
        }
    } catch {
        setLooping(false);
        reconnectModal.classList.replace("components-reconnect-paused", "components-reconnect-resume-failed");
    }
}

async function retryWhenDocumentBecomesVisible() {
    if (document.visibilityState === "visible") {
        await retry();
    }
}
