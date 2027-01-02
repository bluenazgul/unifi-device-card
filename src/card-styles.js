import { normalizeFontScale, normalizePortLedBlinkSpeed } from "./helpers/configuration.js";

export function cardStyles(config) {
  const fontScale = normalizeFontScale(config.font_scale) / 100;
  const themeFont = config.use_theme_font === true;
  const rj45Speed = normalizePortLedBlinkSpeed(config.port_led_blink_speed_rj45 ?? config.port_led_blink_speed);
  const sfpSpeed = normalizePortLedBlinkSpeed(config.port_led_blink_speed_sfp ?? config.port_led_blink_speed);
  return `<style>
      :host {
        /* Fill the grid cell a sections view assigns. The section stretches
           its items to the row height, but the stretch ends at an inline
           host. In a masonry view the wrapper has no fixed height, so 100%
           resolves to auto and nothing changes. */
        display: block;
        height: 100%;
        --udc-bg: #141820;
        --udc-surface: #1e2433;
        --udc-surf2: #252d3d;
        --udc-border: rgba(255,255,255,0.07);
        --udc-accent: #0090d9;
        --udc-green: #31d35f;
        --udc-orange: #f0b312;
        --udc-text: #e2e8f0;
        --udc-muted: #6f7d90;
        --udc-dim: #9aa7b9;
        --udc-r: 14px;
        --udc-rsm: 8px;
        --udc-port-size: 36px;
        --udc-ap-scale: 1;
        --udc-font-scale: ${fontScale};
      }

      ha-card {
        background: var(--udc-card-bg, var(--ha-card-background, var(--card-background-color)));
        border-radius: var(--ha-card-border-radius, 12px);
        overflow: hidden;
        position: relative;
        isolation: isolate;
        height: 100%;
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
      }

      .header {
        padding: 16px 18px 13px;
        background: var(--udc-chrome-bg, linear-gradient(160deg, var(--udc-surface) 0%, var(--udc-bg) 100%));
        border-bottom: 1px solid var(--udc-border);
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 10px;
      }

      .header-info {
        display: grid;
        gap: 2px;
        min-width: 0;
        flex: 1 1 auto;
      }

      .header-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
      }

      .title {
        font-size: calc(1.05rem * var(--udc-font-scale));
        font-weight: 700;
        letter-spacing: -.02em;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        color: var(--udc-title-color, var(--primary-text-color, var(--udc-text)));
      }

      .subtitle {
        font-size: calc(0.73rem * var(--udc-font-scale));
        color: var(--udc-meta-color, var(--udc-muted));
      }

      .subtitle.device-link {
        cursor: pointer;
        width: fit-content;
      }

      .subtitle.device-link:hover,
      .subtitle.device-link:focus-visible {
        color: var(--primary-color, var(--udc-meta-color, var(--udc-muted)));
        text-decoration: underline;
      }

      .subtitle.device-link:focus-visible {
        outline: 2px solid var(--primary-color, currentColor);
        outline-offset: 2px;
        border-radius: 2px;
      }

      .meta-list {
        display: grid;
        gap: 2px;
        margin-top: 4px;
      }

      .meta-list[hidden] { display: none; }

      .meta-row {
        display: flex;
        gap: 6px;
        align-items: baseline;
        font-size: calc(0.73rem * var(--udc-font-scale));
        min-width: 0;
        color: var(--udc-telemetry-color, var(--primary-text-color, var(--udc-text)));
      }

      .meta-label {
        color: inherit;
        white-space: nowrap;
        font-weight: 500;
      }

      .meta-value {
        color: inherit;
        font-weight: 600;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .chip {
        display: flex;
        align-items: center;
        gap: 4px;
        background: var(--udc-button-secondary-bg, var(--udc-surf2));
        border: 1px solid var(--udc-button-border-color, var(--udc-border));
        border-radius: 20px;
        padding: 2px 8px;
        font-size: calc(0.68rem * var(--udc-font-scale));
        font-weight: 600;
        white-space: nowrap;
        color: var(--udc-button-secondary-text-color, var(--udc-dim));
        flex-shrink: 0;
      }

      button.chip {
        cursor: pointer;
        font: inherit;
      }

      button.chip:hover {
        filter: brightness(1.08);
      }

      .chip.compact {
        padding: 1px 7px;
        font-size: calc(0.64rem * var(--udc-font-scale));
      }

      .chip .dot {
        width: 5px;
        height: 5px;
        border-radius: 50%;
        background: var(--udc-green);
        box-shadow: 0 0 5px var(--udc-green);
        animation: blink 2.5s ease-in-out infinite;
      }

      .chip .led-indicator {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: var(--led-indicator, #868b93);
        box-shadow: 0 0 6px color-mix(in srgb, var(--led-indicator, #868b93) 70%, transparent);
      }

      @keyframes blink {
        0%, 100% { opacity: 1; }
        50% { opacity: .4; }
      }

      .ups-header-actions { flex-wrap: wrap; justify-content: flex-end; max-width: 55%; }
      .ups-header-actions .chip { white-space: normal; }

      .ups-summary {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
        gap: 12px;
        margin-bottom: 14px;
      }

      .ups-summary-item { min-width: 0; }
      .ups-meter { height: 6px; border-radius: 4px; background: var(--divider-color, #405269); overflow: hidden; margin-top: 7px; }
      .ups-meter i { display: block; height: 100%; border-radius: inherit; background: var(--primary-color, #0090d9); }
      .ups-action-error { margin-top: 8px; color: var(--error-color, #e86b6b); font-size: calc(.8rem * var(--udc-font-scale)); }
      .action-btn[aria-busy]:disabled { opacity: .55; cursor: default; }
      .ups-outlet-power { font-size: 8px; white-space: nowrap; }

      .power-outlet-panel {
        padding: 16px 14px;
        background: color-mix(in srgb, var(--udc-chrome-bg, var(--card-background-color)) 90%, var(--secondary-text-color) 10%);
      }
      .power-outlet-panel.no-panel-bg { background: var(--udc-chrome-bg, transparent); }
      .power-outlets { display: grid; grid-template-columns: repeat(auto-fit, minmax(100px, 1fr)); gap: 10px; }
      .power-outlet-panel .muted { margin-top: 12px; }
      .power-outlet-panel .power-outlet-port {
        padding: 12px 8px;
        border-color: var(--divider-color, #405269);
        background: var(--udc-card-bg, var(--card-background-color));
        color: var(--primary-text-color);
      }
      .power-outlet-panel .power-outlet-port.selected,
      .power-outlet-panel .power-outlet-port:focus-visible,
      .power-outlet-panel .power-outlet-port:hover {
        border-color: var(--primary-color, #0090d9);
        background: color-mix(in srgb, var(--udc-card-bg, var(--card-background-color)) 90%, var(--primary-color, #0090d9) 10%);
      }
      .power-outlet-symbol { font-size: 24px; line-height: 1; color: var(--secondary-text-color); }
      .power-outlet-symbol.enabled { color: var(--primary-color, #0090d9); }
      .power-outlet-label { width: 100%; font-size: 11px; line-height: 1.3; overflow-wrap: anywhere; }
      .power-outlet-status, .power-outlet-port .ups-outlet-power { font-size: 10px; }

      .ups-visual {
        padding: 18px 20px;
        background: color-mix(in srgb, var(--udc-card-bg, var(--card-background-color)) 94%, #7f8790);
      }

      .ups-visual.tower {
        display: flex;
        justify-content: center;
        padding: 20px;
      }

      .ups-tower {
        position: relative;
        width: 132px;
        height: 286px;
        overflow: hidden;
        border: 1px solid #d7d9dc;
        border-radius: 31px 31px 20px 20px;
        background: linear-gradient(100deg, #e3e5e7 0%, #fbfbfc 16%, #f5f6f7 82%, #d9dcde 100%);
        box-shadow: inset 0 1px 3px #fff, inset 0 -5px 8px rgba(100,106,112,.12), 0 9px 13px -9px rgba(0,0,0,.65);
      }

      .ups-tower-vents {
        position: absolute;
        top: 22px;
        bottom: 24px;
        width: 5px;
        border-radius: 4px;
        background: repeating-linear-gradient(to bottom, #777d82 0 2px, #d9dcde 2px 4px);
        box-shadow: inset 0 0 2px rgba(0,0,0,.7);
      }

      .ups-tower-vents.left { left: 4px; }
      .ups-tower-vents.right { right: 4px; }

      .ups-tower-power {
        position: absolute;
        top: 42px;
        left: 50%;
        width: 31px;
        height: 31px;
        transform: translateX(-50%);
        border: 3px solid #70a9ff;
        border-radius: 50%;
        box-shadow: 0 0 5px rgba(72,143,255,.55), inset 0 0 5px rgba(104,164,255,.25);
      }

      .ups-tower-power span {
        position: absolute;
        top: 7px;
        left: 13px;
        width: 3px;
        height: 11px;
        border-radius: 2px;
        background: #aab0b6;
      }

      .ups-tower-battery {
        position: absolute;
        top: 91px;
        left: 50%;
        display: flex;
        gap: 5px;
        transform: translateX(-50%);
      }

      .ups-tower-battery i {
        width: 3px;
        height: 3px;
        border-radius: 50%;
        background: #aeb6c0;
      }

      .ups-tower-battery i.active {
        background: #69a2ff;
        box-shadow: 0 0 3px rgba(58,132,255,.7);
      }

      .ups-tower-seam {
        position: absolute;
        top: 114px;
        right: 7px;
        left: 7px;
        height: 2px;
        background: linear-gradient(#c5c8cb, #fff);
        box-shadow: 0 1px 2px rgba(90,95,100,.2);
      }

      .ups-tower-logo {
        position: absolute;
        top: 190px;
        left: 50%;
        transform: translateX(-50%);
        color: #e1e3e5;
        font-size: 28px;
        font-weight: 800;
        text-shadow: 0 1px 1px #fff;
      }

      .ups-tower-mark {
        position: absolute;
        bottom: 16px;
        left: 50%;
        transform: translateX(-50%);
        color: #aaaeb2;
        font-size: 6px;
        white-space: nowrap;
      }

      .ups-tower-mark i {
        display: inline-block;
        width: 5px;
        height: 5px;
        border-radius: 50%;
        background: #b9bdc0;
        vertical-align: -1px;
      }

      .ups-connection-panel {
        padding: 14px;
        background: linear-gradient(145deg, #d5d7d8, #b8bbbd);
        border-top: 1px solid rgba(255,255,255,.7);
        border-bottom: 1px solid rgba(55,60,64,.25);
      }

      .ups-connection-panel.tower {
        background: linear-gradient(145deg, #fafbfc, #e6e8ea);
        border-top-color: #fff;
        border-bottom-color: #c9cdd0;
      }

      .ups-connection-panel.no-panel-bg {
        background: var(--udc-chrome-bg, transparent);
        border-top-color: transparent;
        border-bottom-color: transparent;
      }

      .ups-connection-panel.no-panel-bg .panel-label {
        color: var(--secondary-text-color);
      }

      .ups-connection-panel.no-panel-bg .ups-outlet-port {
        color: var(--primary-text-color);
      }

      .ups-connection-panel .panel-label {
        color: #555c62;
        margin-bottom: 10px;
      }

      .ups-physical-outlets {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(58px, 1fr));
        gap: 9px;
      }

      .ups-outlet-port {
        position: relative;
        display: grid;
        justify-items: center;
        gap: 4px;
        min-width: 58px;
        padding: 5px 4px 3px;
        border: 1px solid transparent;
        border-radius: 5px;
        background: transparent;
        color: #3f464c;
        cursor: pointer;
      }

      .ups-outlet-port:hover:not(:disabled),
      .ups-outlet-port:focus-visible,
      .ups-outlet-port.selected {
        border-color: rgba(0,112,190,.65);
        background: rgba(255,255,255,.2);
      }

      .ups-outlet-port.selected {
        box-shadow: 0 0 0 1px rgba(0,112,190,.22);
      }

      .ups-outlet-port:disabled { cursor: default; }

      .ups-outlet-socket {
        position: relative;
        display: block;
        width: 46px;
        height: 32px;
        box-sizing: border-box;
        padding: 4px;
        border: 2px solid #111416;
        border-radius: 7px 7px 5px 5px;
        background: linear-gradient(#272b2e, #090b0d);
        box-shadow: inset 0 0 0 1px #42474a, 0 1px 2px rgba(0,0,0,.5);
        clip-path: polygon(8% 0, 92% 0, 100% 18%, 100% 88%, 92% 100%, 8% 100%, 0 88%, 0 18%);
      }

      .ups-outlet-recess {
        position: relative;
        display: block;
        width: 100%;
        height: 100%;
        box-sizing: border-box;
        border: 1px solid #4b5053;
        border-radius: 4px 4px 3px 3px;
        background: #171a1c;
        box-shadow: inset 0 1px 4px #000;
        clip-path: polygon(8% 0, 92% 0, 100% 18%, 100% 88%, 92% 100%, 8% 100%, 0 88%, 0 18%);
      }

      .ups-outlet-recess i {
        position: absolute;
        width: 5px;
        height: 9px;
        border-radius: 1px;
        background: #020303;
        box-shadow: inset 0 1px 2px #000, 0 0 0 1px #34383b;
      }

      .ups-outlet-recess i:nth-child(1) { top: 11px; left: 6px; }
      .ups-outlet-recess i:nth-child(2) { top: 11px; right: 6px; }
      .ups-outlet-recess i:nth-child(3) {
        top: 3px;
        left: 50%;
        width: 5px;
        height: 8px;
        transform: translateX(-50%);
      }

      .ups-outlet-port.light { color: #626970; }

      .ups-outlet-port.light .ups-outlet-socket {
        border-color: #f7f8f9;
        background: linear-gradient(#fff, #e2e5e7);
        box-shadow: inset 0 0 0 2px #cfd3d6, 0 1px 3px rgba(70,76,82,.35);
      }

      .ups-outlet-port.light .ups-outlet-recess {
        border-color: #c8cdd0;
        background: #edf0f1;
        box-shadow: inset 0 1px 3px rgba(80,86,91,.28);
      }

      .ups-outlet-port.light .ups-outlet-recess i {
        background: #555c61;
        box-shadow: inset 0 1px 2px #33383c, 0 0 0 1px #bbc0c3;
      }

      .ups-outlet-led {
        width: 4px;
        height: 4px;
        border-radius: 50%;
        background: #667078;
        box-shadow: inset 0 0 1px rgba(0,0,0,.8);
      }

      .ups-outlet-port.enabled .ups-outlet-led {
        background: #4792ff;
        box-shadow: 0 0 4px rgba(46,126,255,.9);
      }

      .ups-outlet-label {
        max-width: 62px;
        overflow: hidden;
        font-size: 8px;
        font-weight: 700;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .ups-network-ports {
        display: flex;
        align-items: flex-end;
        justify-content: center;
        gap: 8px;
        margin-top: 13px;
        padding-top: 11px;
        border-top: 1px solid rgba(70,75,80,.22);
      }

      .ups-chassis {
        position: relative;
        box-sizing: border-box;
        width: min(100%, 640px);
        aspect-ratio: 4.9 / 1;
        min-height: 92px;
        margin: 0 auto;
        overflow: hidden;
        border: 1px solid #aeb2b5;
        border-radius: 5px 5px 3px 3px;
        background: linear-gradient(110deg, #dadcdc 0%, #c7c9ca 48%, #e3e4e4 100%);
        box-shadow:
          inset 0 1px 1px rgba(255,255,255,.95),
          inset 0 -6px 8px rgba(83,88,91,.16),
          0 7px 8px -6px rgba(0,0,0,.7);
      }

      .ups-chassis::after {
        content: "";
        position: absolute;
        right: 1.5%;
        bottom: -3px;
        left: 1.5%;
        height: 5px;
        border-radius: 50%;
        background: rgba(66,71,74,.3);
        filter: blur(2px);
      }

      .ups-vents {
        position: absolute;
        right: 3.2%;
        left: 3.2%;
        z-index: 1;
        display: grid;
        grid-template-columns: repeat(5, 1fr);
        gap: 1.2%;
      }

      .ups-vents.top { top: 6%; }
      .ups-vents.bottom { bottom: 7%; }

      .ups-vents span {
        height: 6px;
        border-radius: 0 0 8px 8px;
        background: linear-gradient(#787d80, #f7f8f8 45%, #9b9fa1 55%, #696e71);
        box-shadow: inset 0 1px 1px rgba(33,37,39,.75);
      }

      .ups-vents.bottom span {
        transform: rotate(180deg);
      }

      .ups-power {
        position: absolute;
        top: 38%;
        left: 4.1%;
        width: 16px;
        height: 16px;
        box-sizing: border-box;
        border: 2px solid #0799e4;
        border-radius: 50%;
        box-shadow: 0 0 5px rgba(0,153,228,.45), inset 0 0 4px rgba(255,255,255,.8);
      }

      .ups-power span {
        position: absolute;
        top: 2px;
        left: 5px;
        width: 2px;
        height: 6px;
        border-radius: 1px;
        background: #0799e4;
      }

      .ups-wordmark {
        position: absolute;
        top: 43%;
        left: 7.2%;
        color: #62686d;
        font-size: clamp(5px, 1.3vw, 9px);
        line-height: 1;
        letter-spacing: -.02em;
      }

      .ups-wordmark i {
        display: inline-block;
        width: 4px;
        height: 4px;
        margin-right: 2px;
        border-radius: 50%;
        background: #168ed0;
        vertical-align: 1px;
      }

      .ups-wordmark strong { font-weight: 700; }

      .ups-logo {
        position: absolute;
        top: 38%;
        left: 50%;
        transform: translateX(-50%);
        color: #9ba1a5;
        font-size: clamp(16px, 4vw, 25px);
        font-weight: 800;
        opacity: .8;
      }

      .ups-display {
        position: absolute;
        top: 31%;
        left: 50%;
        display: flex;
        align-items: center;
        gap: 5px;
        width: 21%;
        min-width: 82px;
        height: 31%;
        min-height: 27px;
        padding: 4px 6px;
        box-sizing: border-box;
        transform: translateX(-50%);
        border: 1px solid #070b22;
        border-radius: 3px;
        background: linear-gradient(110deg, #030618, #07103e 62%, #030515);
        box-shadow: inset 0 0 4px rgba(21,71,181,.7), 0 1px 2px rgba(0,0,0,.35);
      }

      .ups-display-reading {
        color: #69b6ff;
        display: grid;
        gap: 1px;
        width: 100%;
        text-align: center;
        line-height: 1;
        overflow: hidden;
      }

      .ups-display-reading strong { font-size: clamp(9px, 1.8vw, 13px); }
      .ups-display-reading small { font-size: clamp(6px, 1.2vw, 8px); white-space: nowrap; }

      .ups-display-grid {
        display: grid;
        flex: 1;
        grid-template-columns: repeat(6, 1fr);
        gap: 2px;
      }

      .ups-display-grid i {
        aspect-ratio: 1.45 / 1;
        border: 1px solid rgba(84,154,255,.52);
        border-radius: 1px;
        background: linear-gradient(135deg, #073a9b, #0879e4);
        box-shadow: inset 0 0 2px rgba(116,189,255,.65);
      }

      .ups-display > span {
        width: 5px;
        height: 5px;
        border-radius: 50%;
        background: #7ca6ff;
        box-shadow: 0 0 3px #367bff;
      }

      @media (max-width: 420px) {
        .ups-visual { padding: 14px 12px; }
        .ups-chassis { min-height: 70px; }
        .ups-vents span { height: 5px; }
        .ups-physical-outlets { grid-template-columns: repeat(auto-fit, minmax(52px, 1fr)); }
      }

      .frontpanel {
        padding: 12px 14px 10px;
        display: grid;
        gap: 3px;
        border-bottom: 1px solid var(--udc-border);
        position: relative;
        z-index: 0;
        overflow: hidden;
        /* In a stretched card the slack collects here, between the header
           and the panel. Panels, details and buttons of one sections view
           row then line up even when a device shows fewer telemetry lines.
           As a nested block in the AP layout this resolves to 0. */
        margin-top: auto;
      }

      .frontpanel.theme-white { background: #d6d6d9; }
      .frontpanel.theme-silver { background: #c4c5c8; }
      .frontpanel.theme-dark { background: #c4c5c8; }
      .frontpanel.no-panel-bg { background: var(--udc-chrome-bg, transparent); }

      .panel-label {
        font-size: calc(0.63rem * var(--udc-font-scale));
        font-weight: 700;
        letter-spacing: .1em;
        text-transform: uppercase;
        margin-bottom: 2px;
        color: var(--udc-label-color, #7c818b);
      }

      .special-row {
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
        margin-bottom: 3px;
      }

      .port-row {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 6px;
        width: 100%;
        align-items: flex-start;
      }

      .port-row-side {
        display: flex;
        gap: 6px;
        margin-left: 12px;
      }

      .frontpanel.rotate180-enabled .panel-label {
        text-align: right;
      }

      .frontpanel.rotate180-enabled .special-row {
        justify-content: flex-end;
      }

      .frontpanel.rotate180-enabled .port-row {
        justify-content: end;
      }

      .frontpanel.single-row .port-row,
      .frontpanel.gateway-single-row .port-row {
        --udc-cols: 8;
      }

      .frontpanel.dual-row .port-row {
        --udc-cols: 8;
      }

      .frontpanel.gateway-rack .port-row {
        --udc-cols: 8;
      }

      .frontpanel.gateway-compact .port-row {
        --udc-cols: 5;
      }

      .frontpanel.six-grid .port-row {
        --udc-cols: 6;
      }

      .frontpanel.eight-grid .port-row {
        --udc-cols: 8;
      }

      .frontpanel.quad-row .port-row {
        --udc-cols: 12;
      }

      .frontpanel.ultra-row .port-row {
        --udc-cols: 7;
      }

      .frontpanel.grid-4 .port-row {
        --udc-cols: 4;
      }

      .frontpanel.grid-5 .port-row {
        --udc-cols: 5;
      }

      .frontpanel.grid-9 .port-row {
        --udc-cols: 9;
      }

      .frontpanel.grid-10 .port-row {
        --udc-cols: 10;
      }

      .frontpanel.ap-disc,
      .frontpanel.ap-in-wall,
      .frontpanel.ap-u7-outdoor,
      .frontpanel.ap-mesh-column,
      .frontpanel.ap-mesh-antenna,
      .frontpanel.ap-ac-mesh,
      .frontpanel.ap-mesh-pro,
      .frontpanel.ap-outdoor-panel,
      .frontpanel.ap-extender,
      .frontpanel.ap-u7-mesh-wall,
      .frontpanel.ap-sector,
      .frontpanel.ap-bridge,
      .frontpanel.ap-device-bridge,
      .frontpanel.ap-device-bridge-iot,
      .frontpanel.ap-device-bridge-pro,
      .frontpanel.ap-device-bridge-sector,
      .frontpanel.ap-building-bridge,
      .frontpanel.ap-e7,
      .frontpanel.ap-e7-audience,
      .frontpanel.ap-basestation,
      .frontpanel.ap-dream-machine,
      .frontpanel.ap-dream-router,
      .frontpanel.ap-5g-backup {
        background: var(--udc-chrome-bg, linear-gradient(160deg, var(--udc-surface) 0%, var(--udc-bg) 100%));
        display: grid;
        place-items: center;
        min-height: calc((225px * var(--udc-ap-scale)) + 34px);
        border-bottom: 1px solid var(--udc-border);
        position: relative;
        overflow: hidden;
        padding: 4px 14px;
      }

      .ap-layout > .frontpanel {
        margin-top: 0;
      }

      .frontpanel.ap-ac-mesh {
        min-height: calc((330px * var(--udc-ap-scale)) + 34px);
      }

      .frontpanel.ap-mesh-antenna {
        min-height: calc((300px * var(--udc-ap-scale)) + 34px);
      }

      .frontpanel.ap-mesh-pro {
        min-height: calc((280px * var(--udc-ap-scale)) + 34px);
      }

      .frontpanel.ap-device-bridge {
        min-height: calc((280px * var(--udc-ap-scale)) + 34px);
      }

      .frontpanel.ap-device-bridge-iot {
        min-height: calc((250px * var(--udc-ap-scale)) + 34px);
      }

      .frontpanel.ap-device-bridge-sector {
        min-height: calc((310px * var(--udc-ap-scale)) + 34px);
      }

      .ap-layout.compact {
        display: grid;
        grid-template-columns: 1fr 1fr;
        align-items: stretch;
      }

      .ap-layout.panel-hidden {
        display: block;
      }

      .ap-layout.compact .frontpanel.ap-disc,
      .ap-layout.compact .frontpanel.ap-in-wall,
      .ap-layout.compact .frontpanel.ap-u7-outdoor,
      .ap-layout.compact .frontpanel.ap-mesh-column,
      .ap-layout.compact .frontpanel.ap-mesh-antenna,
      .ap-layout.compact .frontpanel.ap-ac-mesh,
      .ap-layout.compact .frontpanel.ap-mesh-pro,
      .ap-layout.compact .frontpanel.ap-outdoor-panel,
      .ap-layout.compact .frontpanel.ap-extender,
      .ap-layout.compact .frontpanel.ap-u7-mesh-wall,
      .ap-layout.compact .frontpanel.ap-sector,
      .ap-layout.compact .frontpanel.ap-bridge,
      .ap-layout.compact .frontpanel.ap-device-bridge,
      .ap-layout.compact .frontpanel.ap-device-bridge-iot,
      .ap-layout.compact .frontpanel.ap-device-bridge-pro,
      .ap-layout.compact .frontpanel.ap-device-bridge-sector,
      .ap-layout.compact .frontpanel.ap-building-bridge,
      .ap-layout.compact .frontpanel.ap-e7,
      .ap-layout.compact .frontpanel.ap-e7-audience,
      .ap-layout.compact .frontpanel.ap-basestation,
      .ap-layout.compact .frontpanel.ap-dream-machine,
      .ap-layout.compact .frontpanel.ap-dream-router,
      .ap-layout.compact .frontpanel.ap-5g-backup {
        min-height: 0;
        border-bottom: none;
        border-right: 1px solid var(--udc-border);
      }

      .ap-layout.compact > .frontpanel:not(.ap-disc):not(.ap-in-wall):not(.ap-u7-outdoor):not(.ap-5g-backup) {
        min-height: calc((225px * var(--udc-ap-scale)) + 34px);
      }

      .ap-layout.compact > .frontpanel.ap-mesh-antenna {
        min-height: calc((280px * var(--udc-ap-scale)) + 34px);
      }

      .ap-layout.compact > .frontpanel.ap-ac-mesh {
        min-height: calc((250px * var(--udc-ap-scale)) + 34px);
      }

      .ap-layout.compact .ap-device {
        width: min(100%, calc(180px * var(--udc-ap-scale)));
      }

      .ap-layout.compact .ap-device.ap-5g-device {
        width: min(100%, calc(118px * var(--udc-ap-scale)));
      }

      .ap-layout.compact .ap-device.ap-in-wall-device {
        width: min(100%, calc(112px * var(--udc-ap-scale)));
      }

      .ap-layout.compact .ap-device.ap-u7-outdoor-device {
        width: min(100%, calc(150px * var(--udc-ap-scale)));
      }

      .ap-layout.compact .ap-device.ap-shaped-device {
        width: min(100%, calc(105px * var(--udc-ap-scale)));
      }

      .ap-layout.compact .ap-device.ap-ac-mesh-device {
        width: min(100%, calc(48px * var(--udc-ap-scale)));
      }

      .ap-layout.compact .ap-device.ap-device-bridge-device {
        width: min(100%, calc(90px * var(--udc-ap-scale)));
      }

      .ap-layout.compact .ap-device.ap-device-bridge-iot-device {
        width: min(100%, calc(85px * var(--udc-ap-scale)));
      }

      .ap-layout.compact .ap-device.ap-device-bridge-sector-device {
        width: min(100%, calc(85px * var(--udc-ap-scale)));
      }

      .ap-layout.compact .section {
        display: grid;
        align-content: center;
      }

      .ap-layout.compact .detail-grid {
        grid-template-columns: 1fr;
        gap: 10px;
        margin-bottom: 0;
      }


      .integrated-port-section {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(220px, .9fr);
        gap: 0;
        border-top: 1px solid var(--udc-border);
      }

      .frontpanel.integrated-ports {
        border-bottom: none;
        border-right: 1px solid var(--udc-border);
      }

      .integrated-port-detail {
        display: grid;
        align-content: center;
      }

      .ap-layout.has-integrated-ports {
        border-bottom: none;
      }

      .ap-device {
        width: calc(225px * var(--udc-ap-scale));
        height: auto;
        aspect-ratio: 1 / 1;
        max-width: 100%;
        border-radius: 50%;
        background: var(--udc-ap-inner-color, var(--udc-ap-color, radial-gradient(circle at 30% 28%, #e9edf4 0%, #cfd5df 52%, #b6becb 100%)));
        box-shadow:
          inset -8px -10px 16px rgba(0,0,0,.08),
          inset 9px 12px 17px rgba(255,255,255,.7),
          0 12px 22px rgba(0,0,0,.18);
        display: grid;
        place-items: center;
      }

      .ap-5g-device {
        width: calc(132px * var(--udc-ap-scale));
        height: auto;
        aspect-ratio: 132 / 320;
        border-radius: 24.24% / 10%;
        background: linear-gradient(90deg, #383b3e 0 13%, #f7f8f8 13% 87%, #383b3e 87% 100%);
        box-shadow:
          inset 11px 0 14px rgba(255,255,255,.5),
          inset -11px 0 14px rgba(0,0,0,.08),
          0 16px 28px rgba(0,0,0,.24);
        position: relative;
        overflow: hidden;
        container-type: inline-size;
      }

      .ap-5g-face {
        position: absolute;
        inset: 0 15%;
        border-radius: 18.18cqw;
        background: linear-gradient(90deg, #f2f4f4 0%, #ffffff 44%, #eff2f2 100%);
        box-shadow:
          inset 8px 0 14px rgba(255,255,255,.68),
          inset -8px 0 12px rgba(0,0,0,.04);
      }

      .ap-5g-display {
        position: absolute;
        left: 50%;
        top: 61%;
        width: 44%;
        aspect-ratio: .74 / 1;
        transform: translate(-50%, -50%);
        border-radius: 5.3cqw;
        background: linear-gradient(180deg, #071128 0%, #0d1733 64%, #07101f 100%);
        box-shadow:
          inset 0 1px 0 rgba(255,255,255,.22),
          0 2px 5px rgba(0,0,0,.28);
        color: #eaf3ff;
        display: grid;
        grid-template-rows: auto auto 1fr auto;
        gap: 3.03cqw;
        padding: 4.55cqw;
        font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;
        font-weight: 700;
        line-height: 1;
        box-sizing: border-box;
      }

      .ap-5g-display-top {
        font-size: 9.85cqw;
      }

      .ap-5g-bars {
        display: grid;
        grid-template-columns: repeat(5, 1fr);
        align-items: end;
        gap: .76cqw;
        height: 13.64cqw;
      }

      .ap-5g-bars span {
        display: block;
        border-radius: 1px;
        background: #1fc56c;
        box-shadow: 0 0 3px rgba(31,197,108,.35);
      }

      .ap-5g-bars span:nth-child(1) { height: 45%; }
      .ap-5g-bars span:nth-child(2) { height: 58%; }
      .ap-5g-bars span:nth-child(3) { height: 72%; }
      .ap-5g-bars span:nth-child(4) { height: 86%; }
      .ap-5g-bars span:nth-child(5) { height: 100%; }

      .ap-5g-bars span.inactive {
        background: rgba(198,216,237,.24);
        box-shadow: none;
      }

      .ap-5g-uptime {
        color: #c6d8ed;
        display: grid;
        gap: .76cqw;
        font-size: 3.79cqw;
        line-height: 1;
        text-align: center;
      }

      .ap-5g-uptime-value {
        color: #eaf3ff;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .ap-5g-metrics {
        align-self: end;
        display: grid;
        gap: 2.27cqw;
      }

      .ap-5g-metric {
        display: grid;
        grid-template-columns: 9.85cqw 1fr;
        align-items: center;
        gap: 2.27cqw;
        color: #c6d8ed;
        font-size: 3.79cqw;
      }

      .ap-5g-meter {
        height: 3.03cqw;
        border-radius: 999px;
        background: rgba(255,255,255,.18);
        overflow: hidden;
      }

      .ap-5g-meter span {
        display: block;
        width: var(--ap-5g-meter-value, 0%);
        height: 100%;
        border-radius: inherit;
        background: #2aa7ff;
      }

      .ap-5g-meter.memory span {
        background: #34d979;
      }

      .ap-5g-label {
        position: absolute;
        left: 50%;
        top: 78%;
        transform: translateX(-50%);
        color: rgba(210,215,218,.58);
        font-size: 7.58cqw;
        white-space: nowrap;
      }

      .ap-in-wall-device {
        width: calc(132px * var(--udc-ap-scale));
        aspect-ratio: .64 / 1;
        border-radius: calc(25px * var(--udc-ap-scale));
        background: linear-gradient(145deg, #ffffff 0%, #f7f8f9 58%, #e9ecef 100%);
        border: 1px solid rgba(150, 158, 166, .22);
        box-shadow:
          inset 8px 10px 15px rgba(255,255,255,.8),
          inset -8px -10px 16px rgba(120,128,136,.08),
          0 14px 24px rgba(0,0,0,.18);
        display: grid;
        place-items: center;
        position: relative;
      }

      .ap-in-wall-led {
        position: absolute;
        top: 18%;
        left: 50%;
        width: calc(14px * var(--udc-ap-scale));
        height: calc(3px * var(--udc-ap-scale));
        transform: translateX(-50%);
        border-radius: 999px;
        background: var(--ap-ring-color, #62c8fa);
        box-shadow: 0 0 6px color-mix(in srgb, var(--ap-ring-color, #62c8fa) 55%, transparent);
      }

      .ap-in-wall-led.off {
        background: #aeb4ba;
        box-shadow: none;
      }

      .ap-in-wall-logo {
        color: rgba(180, 188, 195, .48);
        font: 700 calc(34px * var(--udc-ap-scale))/1 ui-sans-serif, system-ui, -apple-system, sans-serif;
        transform: translateY(calc(5px * var(--udc-ap-scale)));
        user-select: none;
      }

      .ap-u7-outdoor-device {
        width: calc(184px * var(--udc-ap-scale));
        aspect-ratio: .82 / 1;
        border-radius: calc(35px * var(--udc-ap-scale));
        background: linear-gradient(145deg, #ffffff 0%, #f5f6f7 58%, #e5e8ea 100%);
        border: 1px solid rgba(150, 158, 166, .18);
        box-shadow:
          inset 9px 11px 17px rgba(255,255,255,.85),
          inset -9px -11px 18px rgba(120,128,136,.09),
          0 14px 24px rgba(0,0,0,.18);
        display: grid;
        place-items: center;
        position: relative;
      }

      .ap-u7-outdoor-logo {
        color: rgba(180, 188, 195, .42);
        font: 700 calc(37px * var(--udc-ap-scale))/1 ui-sans-serif, system-ui, -apple-system, sans-serif;
        transform: translateY(calc(-10px * var(--udc-ap-scale)));
        user-select: none;
      }

      .ap-u7-outdoor-led {
        position: absolute;
        left: 50%;
        bottom: 17%;
        width: calc(4px * var(--udc-ap-scale));
        height: calc(4px * var(--udc-ap-scale));
        transform: translateX(-50%);
        border-radius: 50%;
        background: var(--ap-ring-color, #62c8fa);
        box-shadow: 0 0 6px color-mix(in srgb, var(--ap-ring-color, #62c8fa) 65%, transparent);
      }

      .ap-u7-outdoor-led.off {
        background: #aeb4ba;
        box-shadow: none;
      }

      .ap-shaped-device {
        width: calc(122px * var(--udc-ap-scale));
        aspect-ratio: .48 / 1;
        border-radius: calc(54px * var(--udc-ap-scale));
        background: linear-gradient(145deg, #fff 0%, #f3f5f6 62%, #dfe3e6 100%);
        border: 1px solid rgba(150, 158, 166, .2);
        box-shadow: inset 8px 10px 15px rgba(255,255,255,.8), inset -8px -10px 16px rgba(120,128,136,.08), 0 14px 24px rgba(0,0,0,.18);
        position: relative;
      }

      .ap-shaped-logo {
        position: absolute;
        left: 50%; top: 45%;
        transform: translate(-50%, -50%);
        color: rgba(170, 180, 187, .44);
        font: 700 calc(30px * var(--udc-ap-scale))/1 ui-sans-serif, system-ui, sans-serif;
      }

      .ap-shaped-led {
        position: absolute;
        left: 50%; bottom: 10%;
        width: calc(5px * var(--udc-ap-scale)); height: calc(5px * var(--udc-ap-scale));
        transform: translateX(-50%); border-radius: 50%;
        background: var(--ap-ring-color, #62c8fa);
        box-shadow: 0 0 7px color-mix(in srgb, var(--ap-ring-color, #62c8fa) 65%, transparent);
      }

      .ap-shaped-led.off { background: #aeb4ba; box-shadow: none; }

      .ap-mesh-column-device {
        border-radius: 48% 48% 30% 30% / 12% 12% 7% 7%;
        background: linear-gradient(90deg, #e5e8ea 0%, #fff 36%, #f8f9f9 61%, #d8dcdf 100%);
      }

      .ap-mesh-column-device::before {
        content: "";
        position: absolute;
        z-index: 1;
        box-sizing: border-box;
        left: -1px;
        top: -1px;
        width: calc(100% + 2px);
        height: 17%;
        border: max(2px, calc(3px * var(--udc-ap-scale))) solid var(--ap-ring-color, #62c8fa);
        border-radius: 50%;
        background: radial-gradient(ellipse at 50% 40%, #fff 0%, #f4f6f7 58%, #dce1e4 100%);
        box-shadow: 0 0 calc(9px * var(--udc-ap-scale)) color-mix(in srgb, var(--ap-ring-color, #62c8fa) 58%, transparent);
      }

      .ap-mesh-column-device.off::before {
        border-color: #aeb4ba;
        box-shadow: none;
      }

      .ap-mesh-column-device .ap-shaped-logo {
        z-index: 2;
        top: 7.5%;
        font-size: calc(17px * var(--udc-ap-scale));
      }

      .ap-mesh-column-device .ap-shaped-led { display: none; }

      .ap-dream-machine-device,
      .ap-dream-router-device {
        width: calc(142px * var(--udc-ap-scale));
        aspect-ratio: .61 / 1;
        border-radius: 48% 48% 34% 34% / 15% 15% 12% 12%;
        background: linear-gradient(90deg, #dfe2e4 0%, #fff 30%, #fafafa 64%, #d9dddf 100%);
      }

      .ap-dream-machine-device::before,
      .ap-dream-router-device::before {
        content: "";
        position: absolute;
        z-index: 1;
        box-sizing: border-box;
        left: -1px;
        top: -1px;
        width: calc(100% + 2px);
        height: 18%;
        border: max(2px, calc(3px * var(--udc-ap-scale))) solid var(--ap-ring-color, #62c8fa);
        border-radius: 50%;
        background: radial-gradient(ellipse at 50% 42%, #fff 0%, #f5f6f7 58%, #dce0e3 100%);
        box-shadow: 0 0 calc(10px * var(--udc-ap-scale)) color-mix(in srgb, var(--ap-ring-color, #62c8fa) 58%, transparent);
      }

      .ap-dream-machine-device.off::before,
      .ap-dream-router-device.off::before {
        border-color: #aeb4ba;
        box-shadow: none;
      }

      .ap-dream-machine-device .ap-shaped-logo,
      .ap-dream-machine-device .ap-shaped-led,
      .ap-dream-router-device .ap-shaped-logo,
      .ap-dream-router-device .ap-shaped-led { display: none; }

      .ap-dream-router-display {
        position: absolute;
        z-index: 2;
        left: 50%;
        top: 48%;
        width: calc(16px * var(--udc-ap-scale));
        height: calc(31px * var(--udc-ap-scale));
        transform: translate(-50%, -50%);
        border-radius: calc(8px * var(--udc-ap-scale));
        background: linear-gradient(180deg, #142989 0%, #0647ac 56%, #0878c8 100%);
        border: 1px solid rgba(0, 23, 87, .7);
        box-shadow: inset 0 0 calc(3px * var(--udc-ap-scale)) rgba(81, 202, 255, .45), 0 1px 2px rgba(0, 0, 0, .2);
      }

      .ap-dream-router-display::before {
        content: "";
        position: absolute;
        left: 28%;
        right: 28%;
        top: 28%;
        height: 2px;
        border-radius: 999px;
        background: rgba(255, 255, 255, .9);
        box-shadow: 0 calc(5px * var(--udc-ap-scale)) rgba(113, 231, 255, .9), 0 calc(10px * var(--udc-ap-scale)) rgba(255, 255, 255, .72);
      }

      .ap-mesh-antenna-device { width: calc(105px * var(--udc-ap-scale)); aspect-ratio: .55 / 1; border-radius: calc(22px * var(--udc-ap-scale)); transform: translateY(calc(15px * var(--udc-ap-scale))); }
      .ap-mesh-antenna-device::before,
      .ap-mesh-antenna-device::after {
        content: ""; position: absolute; bottom: 94%; width: 17%; height: 35%;
        border-radius: 999px; background: linear-gradient(90deg, #dfe3e6, #fff 48%, #d9dde0);
        box-shadow: 0 4px 5px rgba(0,0,0,.12);
      }
      .ap-mesh-antenna-device::before { left: 15%; transform: rotate(-5deg); }
      .ap-mesh-antenna-device::after { right: 15%; transform: rotate(5deg); }

      .ap-ac-mesh-device {
        width: calc(72px * var(--udc-ap-scale));
        aspect-ratio: .35 / 1;
        border-radius: 24% 24% 50% 50% / 8% 8% 13% 13%;
        background: linear-gradient(90deg, #e1e5e7 0%, #fff 38%, #f7f8f8 64%, #d6dbde 100%);
        transform: translateY(calc(24px * var(--udc-ap-scale)));
      }

      .ap-ac-mesh-device::before,
      .ap-ac-mesh-device::after {
        content: "";
        position: absolute;
        bottom: 94%;
        width: 16%;
        height: 58%;
        border-radius: 999px;
        background: linear-gradient(90deg, #d9dde0, #fff 48%, #d5dadd);
        box-shadow: 0 3px 5px rgba(0,0,0,.13);
        transform-origin: 50% 100%;
      }

      .ap-ac-mesh-device::before { left: 12%; transform: rotate(-43deg); }
      .ap-ac-mesh-device::after { right: 12%; transform: rotate(43deg); }

      .ap-ac-mesh-device .ap-shaped-logo {
        top: 49%;
        font-size: calc(22px * var(--udc-ap-scale));
      }

      .ap-mesh-pro-device {
        width: calc(145px * var(--udc-ap-scale));
        aspect-ratio: .55 / 1;
        border-radius: 3% / 2%;
        background: linear-gradient(90deg, #e1e5e7 0%, #f8f9f9 13%, #f5f7f7 87%, #d8dddf 100%);
      }

      .ap-mesh-pro-device .ap-shaped-logo {
        top: 49%;
        font-size: calc(28px * var(--udc-ap-scale));
      }

      .ap-mesh-pro-device .ap-shaped-led {
        bottom: 25%;
        width: calc(18px * var(--udc-ap-scale));
        height: calc(3px * var(--udc-ap-scale));
        border-radius: 999px;
      }

      .ap-outdoor-panel-device { width: calc(164px * var(--udc-ap-scale)); aspect-ratio: .68 / 1; border-radius: calc(25px * var(--udc-ap-scale)); }
      .ap-extender-device { width: calc(130px * var(--udc-ap-scale)); aspect-ratio: .62 / 1; border-radius: calc(28px * var(--udc-ap-scale)); }
      .ap-extender-device::after { content: ""; position: absolute; left: 50%; bottom: 5%; width: 27%; height: 7%; transform: translateX(-50%); border-radius: 2px; background: #d8dcdf; }
      .ap-u7-mesh-wall-device {
        width: calc(132px * var(--udc-ap-scale));
        aspect-ratio: 112 / 170;
        border-radius: 21% / 14%;
      }
      .ap-sector-device { width: calc(180px * var(--udc-ap-scale)); aspect-ratio: .78 / 1; border-radius: 50% 50% 14% 14% / 18% 18% 8% 8%; }
      .ap-sector-device::before { content: ""; position: absolute; inset: 7% 8% 12%; border: 1px solid rgba(165,174,181,.24); border-radius: inherit; }
      .ap-bridge-device { width: calc(176px * var(--udc-ap-scale)); aspect-ratio: 1 / 1; border-radius: 50%; }
      .ap-bridge-device::before { content: ""; position: absolute; inset: 9%; border: 2px solid rgba(177,185,191,.25); border-radius: 50%; }

      .ap-device-bridge-device {
        width: calc(115px * var(--udc-ap-scale));
        aspect-ratio: .45 / 1;
        border-radius: 14% / 7%;
        background: linear-gradient(90deg, #dfe3e5 0%, #fff 34%, #f7f8f8 68%, #d7dcde 100%);
      }

      .ap-device-bridge-device::before {
        content: "";
        position: absolute;
        left: 50%;
        top: 14%;
        width: calc(3px * var(--udc-ap-scale));
        height: calc(3px * var(--udc-ap-scale));
        transform: translateX(-50%);
        border-radius: 50%;
        background: var(--ap-ring-color, #62c8fa);
        box-shadow:
          0 calc(7px * var(--udc-ap-scale)) 0 var(--ap-ring-color, #62c8fa),
          0 calc(14px * var(--udc-ap-scale)) 0 var(--ap-ring-color, #62c8fa),
          0 calc(21px * var(--udc-ap-scale)) 0 var(--ap-ring-color, #62c8fa),
          0 calc(28px * var(--udc-ap-scale)) 0 var(--ap-ring-color, #62c8fa);
      }

      .ap-device-bridge-device.off::before {
        background: #aeb4ba;
        box-shadow:
          0 calc(7px * var(--udc-ap-scale)) 0 #aeb4ba,
          0 calc(14px * var(--udc-ap-scale)) 0 #aeb4ba,
          0 calc(21px * var(--udc-ap-scale)) 0 #aeb4ba,
          0 calc(28px * var(--udc-ap-scale)) 0 #aeb4ba;
      }

      .ap-device-bridge-device::after {
        content: "";
        position: absolute;
        left: 47%;
        bottom: 99%;
        width: 6%;
        height: 4%;
        border-radius: 2px 2px 0 0;
        background: #62686c;
      }

      .ap-device-bridge-device .ap-shaped-led { display: none; }

      .ap-device-bridge-iot-device {
        width: calc(125px * var(--udc-ap-scale));
        aspect-ratio: .75 / 1;
        border-radius: 8% / 6%;
        background: linear-gradient(90deg, #dfe3e5 0%, #fff 34%, #f7f8f8 68%, #d7dcde 100%);
      }

      .ap-device-bridge-iot-device::before {
        content: "";
        position: absolute;
        left: 50%;
        top: 27%;
        width: calc(3px * var(--udc-ap-scale));
        height: calc(3px * var(--udc-ap-scale));
        transform: translateX(-50%);
        border-radius: 50%;
        background: var(--ap-ring-color, #62c8fa);
        box-shadow:
          0 calc(7px * var(--udc-ap-scale)) 0 var(--ap-ring-color, #62c8fa),
          0 calc(14px * var(--udc-ap-scale)) 0 var(--ap-ring-color, #62c8fa),
          0 calc(21px * var(--udc-ap-scale)) 0 var(--ap-ring-color, #62c8fa),
          0 calc(28px * var(--udc-ap-scale)) 0 var(--ap-ring-color, #62c8fa);
      }

      .ap-device-bridge-iot-device.off::before {
        background: #aeb4ba;
        box-shadow:
          0 calc(7px * var(--udc-ap-scale)) 0 #aeb4ba,
          0 calc(14px * var(--udc-ap-scale)) 0 #aeb4ba,
          0 calc(21px * var(--udc-ap-scale)) 0 #aeb4ba,
          0 calc(28px * var(--udc-ap-scale)) 0 #aeb4ba;
      }

      .ap-device-bridge-iot-device::after {
        content: "";
        position: absolute;
        left: 39%;
        bottom: 98%;
        width: 22%;
        height: 48%;
        border-radius: 45% 45% 10% 10% / 8% 8% 4% 4%;
        background: linear-gradient(90deg, #d9dddf, #fff 48%, #d4d9dc);
        border-bottom: 1px solid rgba(150,158,166,.3);
        box-shadow: 0 3px 5px rgba(0,0,0,.12);
      }

      .ap-device-bridge-iot-device .ap-shaped-logo {
        top: 73%;
        font-size: calc(25px * var(--udc-ap-scale));
      }

      .ap-device-bridge-iot-device .ap-shaped-led { display: none; }

      .ap-device-bridge-sector-device {
        width: calc(120px * var(--udc-ap-scale));
        aspect-ratio: .42 / 1;
        border-radius: 18% 18% 24% 24% / 6% 6% 5% 5%;
        background: linear-gradient(90deg, #dce1e3 0%, #fff 31%, #f7f8f8 67%, #d5dadd 100%);
      }

      .ap-device-bridge-sector-device .ap-shaped-logo {
        top: 56%;
        font-size: calc(24px * var(--udc-ap-scale));
      }

      .ap-device-bridge-sector-device .ap-shaped-led { display: none; }

      .ap-building-bridge-device,
      .ap-device-bridge-pro-device {
        width: calc(210px * var(--udc-ap-scale));
        aspect-ratio: 1 / 1;
        border-radius: 50%;
        background: radial-gradient(circle at 40% 30%, #fff 0%, #f5f7f8 52%, #dfe4e7 100%);
      }

      .ap-basestation-device {
        width: calc(235px * var(--udc-ap-scale));
        aspect-ratio: 1.9 / 1;
        border-radius: 12% / 22%;
      }

      .ap-basestation-device::before {
        content: "";
        position: absolute;
        left: 28%;
        top: 98%;
        width: 44%;
        height: 18%;
        background: linear-gradient(90deg, transparent 0 8%, #eef0f1 8% 25%, transparent 25% 75%, #eef0f1 75% 92%, transparent 92%);
        filter: drop-shadow(0 2px 2px rgba(0,0,0,.15));
      }

      .ap-basestation-device::after {
        content: "";
        position: absolute;
        left: 45%;
        top: 99%;
        width: 10%;
        height: 7%;
        border-radius: 0 0 4px 4px;
        background: #30363a;
        box-shadow: inset 0 1px 0 rgba(255,255,255,.35), 0 2px 3px rgba(0,0,0,.2);
      }

      .ap-e7-audience-device {
        width: calc(235px * var(--udc-ap-scale));
        aspect-ratio: 2 / 1;
        border-radius: 11% / 22%;
      }

      .ap-e7-audience-device::after {
        content: "";
        position: absolute;
        left: 43%;
        top: 98%;
        width: 14%;
        height: 8%;
        border-radius: 0 0 5px 5px;
        background: #30363a;
        box-shadow: inset 0 1px 0 rgba(255,255,255,.35), 0 2px 3px rgba(0,0,0,.2);
      }

      .ap-shaped-device.edge-glow {
        box-shadow:
          inset 8px 10px 15px rgba(255,255,255,.82),
          inset -8px -10px 16px rgba(120,128,136,.08),
          0 0 0 max(1px, calc(2px * var(--udc-ap-scale))) var(--ap-ring-color, #62c8fa),
          0 0 calc(16px * var(--udc-ap-scale)) color-mix(in srgb, var(--ap-ring-color, #62c8fa) 58%, transparent),
          0 14px 24px rgba(0,0,0,.18);
      }

      .ap-shaped-device.edge-glow.off {
        box-shadow:
          inset 8px 10px 15px rgba(255,255,255,.82),
          inset -8px -10px 16px rgba(120,128,136,.08),
          0 14px 24px rgba(0,0,0,.18);
      }

      .ap-shaped-device.edge-glow .ap-shaped-led { display: none; }

      .ap-e7-device {
        width: calc(210px * var(--udc-ap-scale));
        aspect-ratio: 1 / 1;
        border-radius: 23%;
      }

      .ap-ring {
        width: 41%;
        height: 41%;
        border-radius: 50%;
        border: max(2px, calc(4px * var(--udc-ap-scale))) solid var(--ap-ring-color, var(--udc-ap-ring-color, var(--udc-ap-color, #a5adb8)));
        box-shadow: 0 0 11px rgba(165,173,184,.35);
        display: grid;
        place-items: center;
        transition: border-color .18s ease, box-shadow .18s ease;
      }

      .ap-ring.online {
        border-color: var(--ap-ring-color, var(--udc-ap-ring-color, var(--udc-ap-color, rgb(0, 0, 255))));
        box-shadow:
          0 0 12px color-mix(in srgb, var(--ap-ring-color, var(--udc-ap-ring-color, var(--udc-ap-color, rgb(0, 0, 255)))) 55%, transparent),
          0 0 24px color-mix(in srgb, var(--ap-ring-color, var(--udc-ap-ring-color, var(--udc-ap-color, rgb(0, 0, 255)))) 32%, transparent);
      }

      .ap-ring.off {
        border-color: #868b93;
        box-shadow: inset 0 -1px 0 rgba(0,0,0,.2);
      }

      .ap-logo {
        color: rgba(82, 89, 102, .55);
        font-size: calc(42px * var(--udc-ap-scale));
        font-weight: 700;
        font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;
        line-height: 1;
        transform: translateY(-1px);
        user-select: none;
      }

      .port {
        cursor: pointer;
        font: inherit;
        display: flex;
        flex-direction: column;
        align-items: center;
        width: calc(var(--udc-port-size) - 2px);
        flex: 0 0 calc(var(--udc-port-size) - 2px);
        padding: 0 0 1px;
        border-radius: 2px;
        position: relative;
        min-width: 0;
        border: none;
        background: transparent;
        transition: outline .1s ease, opacity .15s ease, filter .15s ease;
      }

      .port:focus {
        outline: none;
      }

      .port.selected {
        outline: 2px solid var(--udc-accent);
        outline-offset: 1px;
      }

      .port:hover {
        outline: 1px solid rgba(0,144,217,.5);
        outline-offset: 1px;
      }

      .port-housing {
        position: relative;
        width: 100%;
        display: flex;
        justify-content: center;
        align-items: flex-start;
        transition: opacity .15s ease, filter .15s ease;
      }

      .lag-badge {
        position: absolute;
        top: -3px;
        right: -2px;
        z-index: 8;
        padding: 1px 2px;
        border-radius: 2px;
        background: var(--udc-accent);
        color: #fff;
        font-size: 5px;
        font-weight: 800;
        line-height: 1.2;
        letter-spacing: .15px;
        box-shadow: 0 0 0 1px rgba(0,0,0,.35);
        pointer-events: none;
      }

      .port.rotated180 .port-housing {
        transform: rotate(180deg);
      }

      .port.rotated180 .lag-badge {
        transform: rotate(180deg);
      }

      .port.down .port-housing {
        opacity: .42;
        filter: saturate(.45) brightness(.78);
      }

      .port.up .port-housing {
        opacity: 1;
        filter: saturate(1.05) brightness(1.02);
      }

      .port:hover .port-housing,
      .port.selected .port-housing {
        opacity: 1;
        filter: none;
      }

      .port-rj45 {
        position: relative;
        width: calc(var(--udc-port-size) - 2px);
        height: calc(var(--udc-port-size) - 2px);
        background: linear-gradient(180deg, #2e3137 0%, #0b0c0e 100%);
        border: 1px solid #666a72;
        border-radius: 1px 1px 2px 2px;
        box-shadow:
          inset 0 1px 0 rgba(255,255,255,.05),
          inset 0 -1px 0 rgba(0,0,0,.45);
        overflow: hidden;
        z-index: 0;
      }

      .port.odd-even-top .port-rj45 {
        transform: rotate(180deg);
        transform-origin: 50% 50%;
      }

      .port.odd-even-top .rj45-led.left {
        left: 50%;
        right: 0;
        margin-left: 3px;
        margin-right: 0;
      }

      .port.odd-even-top .rj45-led.right {
        right: 50%;
        left: 0;
        margin-right: 3px;
        margin-left: 0;
      }

      .rj45-shell-top {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        height: 2px;
        background: linear-gradient(180deg, rgba(255,255,255,.06) 0%, rgba(255,255,255,0) 100%);
        pointer-events: none;
      }

      .rj45-contacts {
        position: absolute;
        top: 4px;
        left: 4px;
        right: 4px;
        height: 3px;
        display: grid;
        grid-template-columns: repeat(8, 1fr);
        gap: 1px;
        z-index: 2;
      }

      .rj45-contacts span {
        display: block;
        background: #caa252;
        min-width: 0;
      }

      .rj45-cavity {
        position: absolute;
        top: 8px;
        left: 3px;
        right: 3px;
        bottom: 2px;
        background: linear-gradient(180deg, #14181d 0%, #060708 100%);
        z-index: 1;
      }

      .rj45-led {
        position: absolute;
        bottom: 1px;
        height: 4px;
        border-radius: 0;
        background: linear-gradient(180deg, #9ea3ab 0%, #767c85 100%);
        box-shadow:
          inset 0 1px 0 rgba(255,255,255,.16),
          inset 0 -1px 0 rgba(0,0,0,.28);
        z-index: 1;
      }

      .rj45-led.left {
        left: 0;
        right: 50%;
        margin-right: 3px;
      }

      .rj45-led.right {
        right: 0;
        left: 50%;
        margin-left: 3px;
      }

      .rj45-led.orange {
        background: linear-gradient(180deg, #efc14d 0%, #efb21a 58%, #b8820d 100%);
        box-shadow:
          0 0 2px rgba(239,178,26,.42),
          inset 0 1px 0 rgba(255,255,255,.22),
          inset 0 -1px 0 rgba(0,0,0,.35);
      }

      .rj45-led.speed-10-100,
      .rj45-led.speed-2-5g {
        background: var(--udc-link-color-10-100, linear-gradient(180deg, #efc14d 0%, #efb21a 58%, #b8820d 100%));
        box-shadow:
          0 0 2px rgba(239,178,26,.42),
          inset 0 1px 0 rgba(255,255,255,.22),
          inset 0 -1px 0 rgba(0,0,0,.35);
      }

      .rj45-led.speed-2-5g {
        background: var(--udc-link-color-2-5g, linear-gradient(180deg, #efc14d 0%, #efb21a 58%, #b8820d 100%));
      }

      .rj45-led.speed-1000 {
        background: var(--udc-link-color-1000, linear-gradient(180deg, #63ea86 0%, #33d35d 58%, #1c8e3a 100%));
        box-shadow:
          0 0 2px rgba(51,211,93,.42),
          inset 0 1px 0 rgba(255,255,255,.22),
          inset 0 -1px 0 rgba(0,0,0,.35);
      }

      .rj45-led.speed-10g {
        background: var(--udc-link-color-10g, linear-gradient(180deg, #ffffff 0%, #eef3f7 58%, #b8c1c8 100%));
        box-shadow:
          0 0 3px rgba(255,255,255,.72),
          inset 0 1px 0 rgba(255,255,255,.75),
          inset 0 -1px 0 rgba(0,0,0,.22);
      }

      .rj45-led.off {
        background: #868b93;
        box-shadow: inset 0 -1px 0 rgba(0,0,0,.2);
      }

      .port.is-rj45.blink-link-led .rj45-led.right:not(.off) {
        animation: udc-port-link-blink ${rj45Speed}s step-end infinite;
      }

      .port.is-sfp.blink-link-led .sfp-top-led:not(.off) {
        animation: udc-port-link-blink ${sfpSpeed}s step-end infinite;
      }

      @keyframes udc-port-link-blink {
        50% { opacity: .22; }
      }

      @media (prefers-reduced-motion: reduce) {
        .port.blink-link-led .rj45-led.right:not(.off),
        .port.blink-link-led .sfp-top-led:not(.off) {
          animation: none;
        }
      }

      .rj45-notch {
        position: absolute;
        left: 35%;
        right: 35%;
        bottom: 0;
        height: 6px;
        background: #d0d1d4;
        border-radius: 1px 1px 0 0;
        z-index: 6;
      }

      .rj45-floor {
        position: absolute;
        left: 3px;
        right: 3px;
        bottom: 0;
        height: 2px;
        background: #0e1014;
        z-index: 2;
      }

      .port-sfp-wrap {
        width: 100%;
        display: grid;
        justify-items: center;
        gap: 1px;
      }

      .sfp-top-led {
        width: 16px;
        height: 4px;
        border-radius: 0;
        background: linear-gradient(180deg, #9ea3ab 0%, #767c85 100%);
        box-shadow:
          inset 0 1px 0 rgba(255,255,255,.16),
          inset 0 -1px 0 rgba(0,0,0,.28);
      }

      .sfp-top-led.speed-10-100,
      .sfp-top-led.speed-2-5g {
        background: var(--udc-link-color-10-100, linear-gradient(180deg, #efc14d 0%, #efb21a 58%, #b8820d 100%));
        box-shadow:
          0 0 2px rgba(239,178,26,.42),
          inset 0 1px 0 rgba(255,255,255,.22),
          inset 0 -1px 0 rgba(0,0,0,.35);
      }

      .sfp-top-led.speed-2-5g {
        background: var(--udc-link-color-2-5g, linear-gradient(180deg, #efc14d 0%, #efb21a 58%, #b8820d 100%));
      }

      .sfp-top-led.speed-1000 {
        background: var(--udc-link-color-1000, linear-gradient(180deg, #63ea86 0%, #33d35d 58%, #1c8e3a 100%));
        box-shadow:
          0 0 2px rgba(51,211,93,.42),
          inset 0 1px 0 rgba(255,255,255,.22),
          inset 0 -1px 0 rgba(0,0,0,.35);
      }

      .sfp-top-led.speed-10g {
        background: var(--udc-link-color-10g, linear-gradient(180deg, #ffffff 0%, #eef3f7 58%, #b8c1c8 100%));
        box-shadow:
          0 0 3px rgba(255,255,255,.72),
          inset 0 1px 0 rgba(255,255,255,.75),
          inset 0 -1px 0 rgba(0,0,0,.22);
      }

      .sfp-top-led.off {
        background: #868b93;
        box-shadow: inset 0 -1px 0 rgba(0,0,0,.2);
      }

      .port-sfp {
        position: relative;
        width: calc(var(--udc-port-size) - 2px);
        height: var(--udc-port-size);
        z-index: 0;
      }

      .media-qsfp28 .port-sfp { width: var(--udc-port-size); }
      .media-qsfp28 .sfp-top-led { width: 20px; }

      .sfp-frame {
        position: absolute;
        inset: 0;
        background: linear-gradient(180deg, #7d828a 0%, #62676f 100%);
        border: 1px solid #6d7279;
        border-radius: 1px;
      }

      .sfp-rail {
        position: absolute;
        left: 3px;
        right: 3px;
        height: 1px;
        background: rgba(230,235,240,.28);
        z-index: 3;
      }

      .sfp-rail.top {
        top: 5px;
      }

      .sfp-rail.bottom {
        bottom: 5px;
      }

      .sfp-slot {
        position: absolute;
        left: 3px;
        right: 3px;
        top: 5px;
        bottom: 5px;
        background: linear-gradient(180deg, #171b22 0%, #060709 100%);
        border: 1px solid rgba(220,225,230,.10);
        z-index: 1;
      }

      .sfp-inner {
        position: absolute;
        left: 6px;
        right: 6px;
        top: 9px;
        bottom: 9px;
        background: rgba(130,140,155,.16);
        z-index: 2;
      }

      .sfp-latch {
        position: absolute;
        left: 10px;
        right: 10px;
        bottom: 2px;
        height: 4px;
        background: rgba(210,214,220,.48);
        z-index: 4;
      }

      .port.special {
        min-width: calc(var(--udc-port-size) - 2px);
        max-width: calc(var(--udc-port-size) - 2px);
      }

      .port.special .port-num {
        color: var(--udc-special-port-label-color, var(--udc-port-label-color, #646a76));
      }

      .port-num {
        font-size: 7px;
        font-weight: 800;
        line-height: 1;
        margin-top: 1px;
        letter-spacing: 0;
        user-select: none;
        color: var(--udc-port-label-color, #646a76);
        transition: color .15s ease, opacity .15s ease;
      }

      .port.down .port-num {
        color: var(--udc-port-label-color, #4c5260);
        opacity: .6;
      }

      .port.special.down .port-num {
        color: var(--udc-special-port-label-color, var(--udc-port-label-color, #4c5260));
      }

      .port.up .port-num {
        color: var(--udc-port-label-color, #414957);
        opacity: 1;
      }

      .port.special.up .port-num {
        color: var(--udc-special-port-label-color, var(--udc-port-label-color, #414957));
      }

      .port:hover .port-num,
      .port.selected .port-num {
        opacity: 1;
      }

      .port.is-sfp .port-num {
        font-size: 6px;
      }

      .section {
        padding: 12px 14px 14px;
        background: var(--udc-chrome-bg, transparent);
        position: relative;
        z-index: 1;
      }

      .detail-title {
        font-size: calc(0.8rem * var(--udc-font-scale));
        font-weight: 700;
        margin-bottom: 8px;
        color: var(--udc-special-port-label-color, var(--primary-text-color, var(--udc-text)));
      }

      .detail-lag-badge {
        display: inline-block;
        margin-left: 5px;
        padding: 2px 5px;
        border-radius: 3px;
        background: var(--udc-accent);
        color: #fff;
        font-size: calc(.62rem * var(--udc-font-scale));
        line-height: 1.2;
        vertical-align: 1px;
      }

      .network-values {
        display: flex;
        flex-wrap: wrap;
        gap: 6px 16px;
      }

      .network-values .detail-item {
        flex: 1 0 auto;
      }

      .detail-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 6px 10px;
        margin-bottom: 10px;
      }

      .detail-item {
        display: grid;
        gap: 2px;
      }

      .detail-label {
        font-size: calc(0.67rem * var(--udc-font-scale));
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: .06em;
        color: var(--udc-label-color, var(--secondary-text-color, var(--udc-muted)));
      }

      .detail-value {
        font-size: calc(0.85rem * var(--udc-font-scale));
        font-weight: 600;
        color: var(--udc-value-color, var(--primary-text-color, var(--udc-text)));
      }

      .detail-value.online { color: var(--udc-green); }
      .detail-value.offline { color: var(--udc-muted); }
      .detail-value.pending { color: #efb21a; }

      .actions {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        margin-top: 8px;
      }

      .action-btn {
        font: inherit;
        font-size: calc(0.8rem * var(--udc-font-scale));
        font-weight: 600;
        padding: 6px 14px;
        border-radius: var(--udc-rsm);
        border: none;
        cursor: pointer;
        transition: opacity .15s, filter .15s;
      }

      .action-btn:hover { opacity: .85; }
      .action-btn:active { filter: brightness(.9); }

      .action-btn.primary {
        background: var(--udc-button-bg, #0090d9);
        color: var(--udc-button-text-color, #fff);
      }

      .action-btn.primary.dimmed {
        opacity: .52;
        filter: saturate(.6) brightness(.9);
      }

      .action-btn.secondary {
        background: var(--udc-button-secondary-bg, var(--udc-surf2));
        border: 1px solid var(--udc-button-border-color, var(--udc-border));
        color: var(--udc-button-secondary-text-color, var(--primary-text-color, var(--udc-text)));
      }

      .muted {
        color: var(--secondary-text-color, var(--udc-muted));
        font-size: calc(0.82rem * var(--udc-font-scale));
      }

      .empty-state,
      .loading-state {
        padding: 24px 18px;
        color: var(--secondary-text-color, var(--udc-muted));
        font-size: calc(0.85rem * var(--udc-font-scale));
        display: flex;
        align-items: center;
        gap: 10px;
      }

      .spinner {
        width: 16px;
        height: 16px;
        border: 2px solid var(--udc-border);
        border-top-color: #0090d9;
        border-radius: 50%;
        animation: spin .7s linear infinite;
        flex-shrink: 0;
      }

      ${themeFont ? `
      ha-card, .chip, .action-btn {
        font-family: var(--ha-font-family-body, var(--primary-font-family, inherit));
      }
      .title, .detail-title {
        font-family: var(--ha-font-family-heading, inherit);
      }` : ""}

      ${fontScale > 1 || themeFont ? `
      .header, .header-actions, .meta-row { flex-wrap: wrap; }
      .header-info { flex-basis: 12em; }
      .header-actions, .chip, .action-btn { max-width: 100%; box-sizing: border-box; }
      .title, .subtitle, .chip, .meta-label, .action-btn {
        white-space: normal;
        overflow-wrap: anywhere;
      }
      .meta-list, .meta-row, .detail-item, .section { min-width: 0; overflow-wrap: anywhere; }
      .detail-grid { grid-template-columns: repeat(auto-fit, minmax(min(100%, calc(7rem * var(--udc-font-scale))), 1fr)); }
      .network-values .detail-item { flex-shrink: 1; }` : ""}

      @keyframes spin {
        to { transform: rotate(360deg); }
      }

      @media (max-width: 420px) {
        .integrated-port-section {
          grid-template-columns: 1fr;
        }

        .frontpanel.integrated-ports {
          border-right: none;
          border-bottom: 1px solid var(--udc-border);
        }

        .ap-layout.has-integrated-ports:not(.compact) {
          grid-template-columns: 1fr;
        }

      }

    </style>`;
}
