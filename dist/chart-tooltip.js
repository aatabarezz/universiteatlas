(() => {
  const adapters = new WeakMap();
  let nextId = 0;

  function attachQsChartTooltips(root, { label = "Grafik ayrıntıları" } = {}) {
    if (!root) return;
    if (adapters.has(root)) return adapters.get(root);

    const doc = root.ownerDocument;
    const win = doc.defaultView;
    const controller = new win.AbortController();
    const { signal } = controller;
    const selector = "[data-tooltip]";
    const svg = root.querySelector(".fee-chart");
    const groups = [
      { layer: svg?.querySelector("[data-points]"), label: "Üniversite ücretleri", index: 0 },
      { layer: svg?.querySelector("[data-fits]"), label: "Regresyon çizgileri", index: 0 },
    ].filter(group => group.layer);
    const keyboardHelp = "Ok tuşlarıyla gezinin. İlk ve son işaret için Home ve End tuşlarını kullanın.";
    const tooltip = doc.createElement("div");
    tooltip.className = "qs-chart-tooltip";
    tooltip.setAttribute("role", "tooltip");
    tooltip.hidden = true;
    doc.body.append(tooltip);

    const guide = doc.createElement("span");
    guide.id = "qs-chart-keys-" + ++nextId;
    guide.hidden = true;
    guide.textContent = keyboardHelp;
    root.append(guide);

    if (svg) {
      svg.setAttribute("role", "group");
      svg.setAttribute("aria-description", label);
    }

    let active = null;
    let pinned = null;
    let focusedMark = null;
    let dismissed = null;
    let pointer = null;
    let closeTimer;

    function anchorFor(target) {
      const anchor = target?.closest?.(selector);
      return anchor && root.contains(anchor) && anchor.getAttribute("data-tooltip")?.trim() ? anchor : null;
    }

    function position() {
      if (!active) return;
      if (!root.contains(active)) {
        close();
        return;
      }

      const visual = win.visualViewport;
      const left = visual?.offsetLeft ?? 0;
      const top = visual?.offsetTop ?? 0;
      const right = left + (visual?.width ?? doc.documentElement.clientWidth);
      const bottom = top + (visual?.height ?? doc.documentElement.clientHeight);
      const padding = 8;
      const gap = 10;
      tooltip.style.maxWidth = Math.max(1, Math.min(320, right - left - 2 * padding)) + "px";
      tooltip.style.maxHeight = Math.max(1, bottom - top - 2 * padding) + "px";
      const bounds = tooltip.getBoundingClientRect();
      const anchor = active.getBoundingClientRect();
      const x = pointer?.x ?? (anchor.left + anchor.right) / 2;
      const below = pointer ? pointer.y + gap : anchor.bottom + gap;
      const above = pointer ? pointer.y - gap - bounds.height : anchor.top - gap - bounds.height;
      const calcLeft = x + gap + bounds.width <= right - padding ? x + gap : x - gap - bounds.width;
      const calcTop = below + bounds.height <= bottom - padding ? below : above;
      tooltip.style.left = Math.min(right - padding - bounds.width, Math.max(left + padding, calcLeft)) + "px";
      tooltip.style.top = Math.min(bottom - padding - bounds.height, Math.max(top + padding, calcTop)) + "px";
    }

    function close() {
      win.clearTimeout(closeTimer);
      active = null;
      pinned = null;
      pointer = null;
      tooltip.hidden = true;
    }

    function renderContent(anchor) {
      const text = anchor.getAttribute("data-tooltip");
      if (anchor.dataset.tooltipFormat !== "point") {
        tooltip.textContent = text;
        return;
      }

      const [price, ...schools] = text.split("\n\n");
      const amount = doc.createElement("strong");
      amount.className = "qs-chart-tooltip-price";
      amount.textContent = price;
      const summaries = schools.map(summary => {
        const [name, ...details] = summary.split("\n");
        const block = doc.createElement("div");
        block.className = "qs-chart-tooltip-school";
        const label = doc.createElement("strong");
        label.textContent = name;
        const meta = doc.createElement("span");
        meta.textContent = details.join("\n");
        block.append(label, meta);
        return block;
      });
      tooltip.replaceChildren(amount, ...summaries);
    }

    function show(anchor, event, persist = false) {
      if (!anchor || anchor === dismissed) return;
      win.clearTimeout(closeTimer);
      active = anchor;
      pinned = persist ? anchor : null;
      pointer = event ? { x: event.clientX, y: event.clientY } : null;
      renderContent(anchor);
      tooltip.hidden = false;
      position();
    }

    function scheduleClose() {
      win.clearTimeout(closeTimer);
      closeTimer = win.setTimeout(() => {
        if (!pinned && doc.activeElement !== active) close();
      }, 140);
    }

    function refreshMarks() {
      for (const group of groups) {
        group.layer.setAttribute("role", "group");
        group.layer.setAttribute("aria-label", group.label);
        group.layer.setAttribute("aria-describedby", guide.id);
        group.items = [...group.layer.querySelectorAll(selector)];
        group.index = Math.min(group.index, Math.max(0, group.items.length - 1));
        group.items.forEach((node, index) => {
          node.setAttribute("tabindex", index === group.index ? "0" : "-1");
          node.setAttribute("role", "img");
          node.setAttribute("aria-label", node.getAttribute("data-tooltip"));
          node.classList.add("qs-chart-mark");
        });
      }
      for (const node of root.querySelectorAll(selector)) {
        if (svg?.contains(node)) continue;
        const detail = node.getAttribute("data-tooltip");
        const visible = node.textContent.trim();
        if (node.matches("button, a")) {
          if (visible && node.getAttribute("aria-label") === detail) node.setAttribute("aria-label", visible);
        } else {
          node.tabIndex = 0;
        }
        if (detail && detail !== visible) node.setAttribute("aria-description", detail);
        else node.removeAttribute("aria-description");
      }
    }

    function setCurrent(group, item) {
      const index = group.items.indexOf(item);
      if (index < 0) return;
      group.items[group.index]?.setAttribute("tabindex", "-1");
      group.index = index;
      item.setAttribute("tabindex", "0");
    }

    root.addEventListener("pointerover", event => {
      if (event.pointerType === "touch" || pinned) return;
      const anchor = anchorFor(event.target);
      if (anchor && anchor !== anchorFor(event.relatedTarget)) show(anchor, event);
    }, { signal });
    root.addEventListener("pointerout", event => {
      const anchor = anchorFor(event.target);
      if (anchor && anchor !== anchorFor(event.relatedTarget)) {
        if (dismissed === anchor) dismissed = null;
        if (active === anchor && !pinned) scheduleClose();
      }
    }, { signal });
    tooltip.addEventListener("pointerenter", () => win.clearTimeout(closeTimer), { signal });
    tooltip.addEventListener("pointerleave", scheduleClose, { signal });

    root.addEventListener("pointerup", event => {
      if (event.pointerType !== "touch" && event.pointerType !== "pen") return;
      const anchor = anchorFor(event.target);
      if (!anchor) return;
      if (pinned === anchor) {
        close();
        return;
      }
      dismissed = null;
      show(anchor, event, true);
    }, { signal });

    root.addEventListener("focusin", event => {
      const anchor = anchorFor(event.target);
      if (!anchor) return;
      const group = groups.find(item => item.items.includes(anchor));
      if (group) {
        focusedMark = anchor;
        setCurrent(group, anchor);
      }
      if (!pinned) show(anchor);
    }, { signal });
    root.addEventListener("focusout", event => {
      const anchor = anchorFor(event.target);
      if (dismissed === anchor) dismissed = null;
      if (event.relatedTarget && focusedMark === anchor) focusedMark = null;
      if (anchor && active === anchor && !pinned) scheduleClose();
    }, { signal });
    root.addEventListener("keydown", event => {
      const group = groups.find(item => item.items.includes(event.target));
      if (!group) return;
      let next = group.index;
      if (["ArrowRight", "ArrowDown"].includes(event.key)) next++;
      else if (["ArrowLeft", "ArrowUp"].includes(event.key)) next--;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = group.items.length - 1;
      else return;
      event.preventDefault();
      const item = group.items[Math.min(group.items.length - 1, Math.max(0, next))];
      item?.focus();
    }, { signal });
    doc.addEventListener("keydown", event => {
      if (event.key !== "Escape" || !active) return;
      dismissed = active;
      close();
    }, { signal });
    doc.addEventListener("pointerdown", event => {
      if (tooltip.contains(event.target)) return;
      const anchor = anchorFor(event.target);
      if (active && anchor !== active) close();
      if (dismissed && anchor !== dismissed) dismissed = null;
    }, { capture: true, signal });

    function onViewportChange(event) {
      if (event?.target instanceof win.Node && tooltip.contains(event.target)) return;
      if (active && pointer && !pinned && doc.activeElement !== active) close();
      else {
        pointer = null;
        position();
      }
    }

    win.addEventListener("scroll", onViewportChange, { capture: true, passive: true, signal });
    win.addEventListener("resize", onViewportChange, { passive: true, signal });
    win.visualViewport?.addEventListener("resize", onViewportChange, { passive: true, signal });
    win.visualViewport?.addEventListener("scroll", onViewportChange, { passive: true, signal });

    refreshMarks();
    const observer = new win.MutationObserver(() => {
      const replacedGroup = focusedMark && !root.contains(focusedMark)
        ? groups.find(group => group.items.includes(focusedMark))
        : null;
      const priorTooltip = focusedMark?.getAttribute("data-tooltip");
      refreshMarks();

      if (active) {
        if (!anchorFor(active)) close();
        else {
          renderContent(active);
          position();
        }
      }

      if (replacedGroup && doc.activeElement === doc.body) {
        focusedMark = null;
        const replacement = replacedGroup.items.find(item => item.getAttribute("data-tooltip") === priorTooltip)
          ?? replacedGroup.items[replacedGroup.index];
        replacement?.focus({ preventScroll: true });
      }
    });
    observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-tooltip"] });

    const style = doc.createElement("style");
    style.textContent = ".qs-chart-mark:focus-visible{outline:2px solid var(--qs-tooltip-focus,#9c6320);outline-offset:4px}.qs-chart-mark.fit-hit:focus-visible{stroke:var(--qs-tooltip-focus,#9c6320);stroke-width:3;outline:none}";
    root.append(style);

    function destroy() {
      close();
      observer.disconnect();
      controller.abort();
      style.remove();
      guide.remove();
      tooltip.remove();
      adapters.delete(root);
    }

    adapters.set(root, destroy);
    return destroy;
  }

  window.attachQsChartTooltips = attachQsChartTooltips;
})();
