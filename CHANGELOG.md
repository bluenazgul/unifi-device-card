# Changelog

## [v1.0.12]

### 🐛 Bug Fixes

- Show the translated link status in port details and tooltips instead of the internal `no_link` key.
- Preserve literal dollar signs and special characters in port and outlet confirmation dialogs.
- Refresh port tooltips when Home Assistant adds, replaces or removes client states in the same `hass.states` object.
- Clear manual link-speed sensor mappings when switching devices in the editor.
- Prevent WAN and WAN2 from sharing a physical port when combining automatic and manual selections in the editor.
- Recognize prefixed U7-LR names and non-breaking hyphens in U7-LR and U7-IW without confusing them with older AC models.
- Recognize Device Bridge Pro from the UniFi controller code `UDB`, the original Device Bridge from `UACCMPOEAF` and Device Bridge IoT from `UACCEA03`. Preserve the original `fake:UDB` preview.
- Map `U7ENT` to U7 Pro Max and distinguish Flex Mini 2.5G from Flex Mini. Recognize additional UniFi short names for access points, switches, gateways and UPS devices.
- Consolidate duplicate device previews while retaining saved preview IDs. Distinguish the US 8 60W and the USW Industrial hardware revisions in the editor.

### ✨ Improvements

- Show the U5G Max Outdoor (`UMBBE631`) with the outdoor panel design and link status.
- Localize port details, controls and confirmation messages in Swedish, Danish, Norwegian, Finnish, Polish and Czech.

### 🛠️ Code Refactoring

- Split visual editor forms, event bindings, configuration handling, port choices, color helpers and diagnostics into modules under `src/editor/`. Keep the existing editor entry point and YAML options.
- Verify that the card and editor ship in one standalone JavaScript file. Test existing card settings against the built release file.
- Split registry access, device discovery, telemetry, port mapping, state formatting and configuration into dedicated modules under `src/helpers/`. Keep existing imports from `src/helpers.js` working.
- Separate card and editor styles into `card-styles.js` and `editor-styles.js`. Share validation for port lists, sizes, opacity and LED blink speeds.
- Move client discovery, change detection and tooltip data into `port-clients.js`. Skip client scans on cards without visible network ports and collect port diagnostics only when logging requires them.
- Split device rendering into modules under `src/renderers/`. Switches and gateways share the network renderer. Access points, UPS and SmartPower devices have dedicated renderers, with shared power summaries and outlet counts for UPS and SmartPower.
- Reuse port rows, details and controls across layouts. Centralize DOM updates and event binding in the card so retained controls keep a single handler.
- Consolidate model identifier resolution and check all registered model aliases. Extend regression tests for editor interactions, layout changes, live client updates and translation placeholders.
- Enable the recommended ESLint rules, remove unused code and update the HTML parser used by the test environment.

### ✨ Hints

If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal or buy me a coffee.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

<a href="https://www.buymeacoffee.com/bluenazgul" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" width="217" height="60" ></a>

## [v1.0.11]

### 🐛 Bug Fixes

- Restore the original PoE controls and traffic readings when a manual link speed sensor is changed or removed.
- Fix the UAP In-Wall HD (UHDIW) layout in the card and editor. Port 5 is the PoE input and uplink. LAN ports 1–4 remain visible even when Home Assistant reports only active ports ([#353](https://github.com/bluenazgul/unifi-device-card/issues/353)).
- Keep all LAN ports visible on AC In-Wall, AC In-Wall Pro, U6 In-Wall, U6 Enterprise In-Wall and U7 In-Wall devices. Recognize `G7IW` as U7 In-Wall and distinguish it from the legacy AC model `U7IW`.
- Respect each model’s declared PoE output range when mapping link speed sensors manually. On the UAP In-Wall HD, only LAN 1 supports PoE passthrough.

### ✨ Hints

If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal or buy me a coffee.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

<a href="https://www.buymeacoffee.com/bluenazgul" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" width="217" height="60" ></a>

## [v1.0.10]

### ✨ Features

- Adjust card text size from 80% to 200%, reset it to 100%, and optionally use theme fonts under **Customize appearance** in the visual editor or via YAML ([#349](https://github.com/bluenazgul/unifi-device-card/issues/349)).
- Show available uplink RX/TX rates and active MLO link counts on access points, and the latest speedtest results on gateways. Missing readings stay hidden. Both options are off by default and can be enabled in the visual editor.

### 🐛 Bug Fixes

- Refresh port tooltips when external clients change through a live Home Assistant states getter. Exclude trackers marked `not_home` even if they retain their switch and port attributes.

### ✨ Hints

If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal or buy me a coffee.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

<a href="https://www.buymeacoffee.com/bluenazgul" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" width="217" height="60" ></a>

## [v1.0.9]

### 🐛 Bug Fixes

- Exclude UniFi WLANs (SSIDs) from the device picker and card suggestions. Their client counts could make them appear as access points.
- Apply device and control removals even when another registry request fails. Only the failed list falls back to its last available data.
- Share registry requests across cards and the editor. Retry failed requests after 5, 10, 20 and then 30 seconds until recovery. The editor restores the device selection automatically. Cards retry missing devices after 31 seconds when all requests succeed.
- Use Home Assistant's `config_entries/get` WebSocket command so the card can identify UniFi devices that rely on their configuration entry ([#341](https://github.com/bluenazgul/unifi-device-card/issues/341)).

### ✨ Hints

If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal or buy me a coffee.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

<a href="https://www.buymeacoffee.com/bluenazgul" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" width="217" height="60" ></a>

## [v1.0.8]

### ✨ Features

- Ask for confirmation before device reboots and PoE power cycles by default. Allow an opt-out per card in the visual editor or YAML. Thanks to [@raiton30](https://github.com/raiton30) for [#336](https://github.com/bluenazgul/unifi-device-card/pull/336).

### 🐛 Bug Fixes

- Localize the Reboot and PoE Power Cycle buttons and confirmation prompts in Swedish, Danish, Norwegian, Finnish, Polish, and Czech.

### Documentation

- See [Contributors](README.md#contributors) in the README for a list of community contributions and their pull requests.

### ✨ Hints

If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal or buy me a coffee.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

<a href="https://www.buymeacoffee.com/bluenazgul" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" width="217" height="60" ></a>

## [v1.0.7]

### 🐛 Bug Fixes

- Recognize the Cloud Gateway Fiber when Home Assistant reports `UDMA6A8` or `UCGF` and show its product name and seven-port layout (#334).
- Recognize additional UniFi gateway, access point, bridge, and regional UPS hardware codes and apply their correct device types and layouts.
- Restore the SFP+ WAN slot on the Dream Router 5G Max, the RJ45 ports on the USW Industrial, and the optical port types and PoE ranges on Gen1 US-24 and US-48 switches.
- Expose dynamic LAN port details in the UPS card editor so the management port and outlets can be configured independently.

### ✨ Hints

If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal or buy me a coffee.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

<a href="https://www.buymeacoffee.com/bluenazgul" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" width="217" height="60" ></a>

## [v1.0.6]

### ✨ Features

- Add model detection and port layouts for Enterprise Firewall Core, Gateway Enterprise, and Gateway Fiber.
- Add Pro 8 PoE, Pro XG Aggregation, Long-Range Switch 8 PoE, Enterprise Campus Switch Core, Enterprise Campus 24S and 48S, Enterprise Audio/Video XG 24 PoE, and Enterprise Audio/Video Fiber. Show QSFP28 cages where fitted.
- Add the U7 Industrial and U7 Mesh Wall access points, plus E7 Campus Indoor and E7 Audience Indoor with dual-port panels when Home Assistant exposes both ports.

### 🐛 Bug Fixes

- Restore port status, link speeds, PoE controls, and outlet monitoring and controls with the UniFi Network child devices introduced in Home Assistant 2026.12. Keep supporting entities attached directly to the hardware in Home Assistant 2026.11 and earlier (#330).
- Match interface-named ports on USG and USG Pro 4, and keep Dream Wall WAN and SFP+ readings on their physical front-panel slots (#330).
- Correct the Dream Machine Beast and Enterprise Campus Aggregation port counts. Correct the SFP28 layouts on the Enterprise Campus PoE switches and add the two missing QSFP28 cages on the 24S/48S PoE models.
- Recognize U7 Long-Range, U7 In-Wall, and U6+ by their marketed names and controller codes. Preserve recognition of the older AC devices that use the internal codes `U7LR` and `U7IW`.

### ✨ Hints

If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal or buy me a coffee.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

<a href="https://www.buymeacoffee.com/bluenazgul" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" width="217" height="60" ></a>

## [v1.0.5]

### 🐛 Bug Fixes

- Recognize UniFi Express 7 hardware identifiers `UDMA69` and `UDMA69B` in `model` or `model_id`, including missing model IDs and numeric hardware versions; retain the two-port LAN/WAN layout instead of rendering ghost ports (#323).
- Keep independent snapshots of relevant entity references so link-speed recovery and link/PoE changes refresh selected and non-selected ports even when a wrapper reuses the Home Assistant object or its state map; preserve port selection and unchanged card content (#324).
- Rebuild and verify dev-release bundles with the requested version, publish their source commit and SHA-256 checksum, and use base-version changelog notes for preview suffixes such as `1.0.5b2`; stop when those notes are missing.

### ✨ Hints

If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal or buy me a coffee.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

<a href="https://www.buymeacoffee.com/bluenazgul" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" width="217" height="60" ></a>

## [v1.0.4]

### ✨ Features

- Add independent `show_header`, `show_header_button`, and `show_panel_label` options (default `true`) to hide model/firmware, header actions/badges, and the front panel label (#318). Remove empty headers when all header content is hidden.
- Group model/firmware, header actions, and telemetry under Header in the editor; add the label toggle under Frontpanel and translate the new controls in all twelve supported languages.

### 🐛 Bug Fixes

- Guard against missing port speed sensors when applying manual sensor overrides (#317).

### 📚 Documentation

- Use HTML width and height attributes for the Buy Me a Coffee button in the README and new release notes so its size survives HACS/Marketplace Markdown sanitization.
- Hide installation instructions and development details only in the Marketplace README view, including their navigation links. Keep HACS instructions for Home Assistant versions before 2026.11 and add installation steps for the built-in Marketplace on 2026.11 and newer.

### ✨ Hints

If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal or buy me a coffee.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

<a href="https://www.buymeacoffee.com/bluenazgul" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" width="217" height="60" ></a>

## [v1.0.3]

### 🐛 Bug Fixes

- Recognize the U7 Pro Wall reported by Home Assistant as `U7PIW` in either `model` or `model_id`, including an empty `model_id` with hardware version `7`; show its product name and In-Wall graphic in normal and compact views (#313).

### ✨ Hints

If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal or buy me a coffee.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

<a href="https://www.buymeacoffee.com/bluenazgul" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" style="height: 60px !important;width: 217px !important;" ></a>

## [v1.0.2]

### 🐛 Bug Fixes

- Restore the amber PoE port LED when PoE is active; configurable link LED colors remain independent.

### ✨ Hints

If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal or buy me a coffee.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

<a href="https://www.buymeacoffee.com/bluenazgul" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" style="height: 60px !important;width: 217px !important;" ></a>

## [v1.0.1]

### 🐛 Bug Fixes

- Preserve the card DOM when rendered content is unchanged and keep device content visible during background context refreshes, preventing unnecessary port-panel flicker (#304). Keep client tooltips, language changes, and retained controls updating correctly.
- Update visible CPU, memory, temperature, and other header metrics in place so telemetry changes no longer rebuild the port panel (#304). Keep metric availability, fallbacks, and visibility settings live without resetting controls or port selection.

### ✨ Hints

If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal or buy me a coffee.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

<a href="https://www.buymeacoffee.com/bluenazgul" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" style="height: 60px !important;width: 217px !important;" ></a>

## [v1.0.0]

### 💥 Breaking Changes

- **Minimum Home Assistant Core version: 2026.9.0.** This requirement is declared in `hacs.json`. Upgrade Home Assistant before updating the card, or keep a compatible **v0.8.x** card release on older Home Assistant versions.
- Remove the deprecated device-registry `config_entries` fallback and identity field. Device ownership now uses `config_entry_id` exclusively, ahead of the scheduled Home Assistant Core **2027.8** removal. Existing card YAML and device selections remain compatible.

### ✨ Improvements

- Reorganize the README with focused YAML examples, a grouped configuration reference, and clearer option defaults and precedence.
- Add SmartPower Strip (`UP6` / `USP-Strip`) and PDU Pro (`USPPDUP` / `USP-PDU-Pro`) support with an outlet overview, Console names, USB relays, available AC telemetry, and the existing UPS outlet control/editor options.
- Add SmartPower outlet diagnostics without requiring metering on Strip/USB outlets or UPS battery sensors.
- Add UniFi UPS Tower (`USWDA24`) detection with a dedicated white tower rendering.
- Display selectable C13-style UPS power outlets on a dedicated back panel alongside the management RJ45 port, with a separate control button in the selected outlet details; outlets are black on the silver rack UPS models and white on the UPS Tower.
- Add a UPS view selector for combined front/back rendering, front-only rendering with telemetry, or back-panel rendering with telemetry and controls.
- Add UPS editor options to hide the back-panel background and show outlet details only after selection, independently of RJ45 details.
- Show per-outlet power from UniFi Network's metered outlet sensors, including renamed and hidden enabled entities.
- Add a battery progress bar and readable remaining runtime, and connect UPS Tower battery indicators and the UPS 2U Pro display to reported battery telemetry.
- Prefer outlet names supplied by the UniFi Console, add an outlet-on counter, and offer an initial outlet selection and optional power badges.
- Display UPS load percentage only when the integration exposes a valid matching AC power budget and consumption pair.
- Add dedicated UPS/outlet diagnostics that distinguish disabled, unavailable, and unexposed entities, plus optional confirmation and visible feedback for outlet commands.

### 🐛 Bug Fixes

- Keep outlet-capable network devices such as USW Mission Critical classified as switches, preserving their network ports and PoE controls.
- Preserve selected UPS outlets during context refreshes and select the first outlet by default when dynamic outlet details are disabled.
- Keep unavailable outlet states distinct from powered-off outlets and disable their control buttons until the switch is available.
- Preserve default RJ45 details when dynamic UPS outlet details are enabled independently, and restore them after deselecting an outlet.
- Prevent repeated outlet commands while awaiting state confirmation, show service failures and confirmation timeouts, and clear pending actions when switching devices.

### ✨ Hints

If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal or buy me a coffee.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

<a href="https://www.buymeacoffee.com/bluenazgul" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" style="height: 60px !important;width: 217px !important;" ></a>

## [v0.8.9]

### ✨ Improvements
- Prepare for Home Assistant's (2026.10) UniFi UPS support by recognizing UPS 2U models, rendering their silver rackmount fronts (including the UPS 2U Pro display), and displaying battery, runtime, voltage, current, output power, and power-factor telemetry.

### 🐛 Bug Fixes
- Keep renamed UPS telemetry sensors discoverable through their stable UniFi unique IDs, even when entity-registry translation metadata is unavailable.
- Use the dedicated UPS sensor set for editor telemetry checks instead of requiring CPU, memory, and temperature sensors, and keep hidden UPS telemetry values updating live.
- Keep UPS output power and output power factor mapped to their respective sensors when legacy entity-registry data lacks translation metadata.
- Hide the UPS telemetry section completely when header telemetry is disabled.
- Add UPS telemetry translations for every language supported by the card.
- Recognize UniFi Cable Internet (`UCI`) as a silver one-port network appliance instead of an access point; the cable connector remains omitted because the UniFi integration does not expose it.
- Add distinct hybrid gateway/access-point graphics for the Dream Router 7 (`UDR7`), Dream Router (`UDR`), and original Dream Machine (`UDM`): both routers include their front display, while the Dream Machine uses the same enclosure without a display.
- Keep Home Assistant's `UDMA67A (UDR7)` identity mapped to Dream Router 7, a plain `UDMA67A` mapped to Dream Machine, and `UDM-Pro` mapped separately to Dream Machine Pro.

### ✨ Hints

If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal or buy me a coffee.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

<a href="https://www.buymeacoffee.com/bluenazgul" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" style="height: 60px !important;width: 217px !important;" ></a>

## [v0.8.8]

### ✨ Improvements
- Match link LED colors to negotiated speeds: amber for 10/100 Mbps and 2.5 GbE, green for 1 GbE, and white for 5/10 GbE, including SFP ports.
- Add optional YAML color overrides (how to use please check readme.md) for the 10/100 Mbps, 1 GbE, 2.5 GbE, and 5/10 GbE link LED speed classes.
- Display access points reported as `UAPA6A9` with their U7 Pro XG product name.

### 🐛 Bug Fixes
- Recognize the `UDB-S` Device Bridge Switch as an eight-port PoE+ switch with a wireless uplink instead of an access point.
- Recognize UniFi's internal and hardware-revision identifiers for supported Flex, Lite, Standard, Pro, Pro XG, Pro HD, WAN, Industrial, and Enterprise Campus switches, including all four SFP+ ports on the Pro HD 24 models.
- Use the hardware port definitions for internal switch revisions, including SFP28 uplinks on Pro XG models, the three SFP+ ports on the USW WAN, and the ten PoE RJ45 ports on the `USWED05` Industrial revision.
- Preserve existing `default_uplink_port` selections when applying the corrected Pro XG and USW WAN port definitions.

### ✨ Hints

If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal or buy me a coffee.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

<a href="https://www.buymeacoffee.com/bluenazgul" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" style="height: 60px !important;width: 217px !important;" ></a>

## [v0.8.7]

### 🐛 Bug Fixes
- Keep the combined, network, and access-point layout selector available for the UniFi Dream Wall.
- Recognize the `USG-PRO` model identifier as the existing USG Pro 4 (`UGW4`) gateway.
- Recognize the `UHDIW` model identifier reported by Home Assistant as a UAP In-Wall HD, with PoE output on port 1 and the uplink/PoE input assigned to port 4.
- Fall back to the AP-only view when a supported multi-port access point has fewer than two discovered ports.

### ✨ Improvements
- Extend initial port selection to compatible access points with integrated switches and translate the related editor controls into every language available in the card.
- Add discovered port panels for explicitly supported multi-port access points and prefer their PoE-in uplink as the initial port.

### ✨ Hints

If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal or buy me a coffee.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

<a href="https://www.buymeacoffee.com/bluenazgul" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" style="height: 60px !important;width: 217px !important;" ></a>

## [v0.8.6]

### ✨ Improvements
- Add optional YAML-only `lag_groups` configuration for visually identifying manually grouped LAG member ports without changing their individual telemetry-derived states.

### ✨ Hints

If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal or buy me a coffee.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

<a href="https://www.buymeacoffee.com/bluenazgul" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" style="height: 60px !important;width: 217px !important;" ></a>

## [v0.8.5]

### 🐛 Bug Fixes
- Adapt standalone UniFi device discovery to the Home Assistant 2026.9 device-registry changes by excluding logical child devices.
- Classify supported UniFi hardware from Home Assistant's stable `model_id` even when optional device-stat entities are unavailable.
- Add an optional editor setting to preserve the existing initial port, automatically prefer an active uplink, or manually select a default uplink port.

### ✨ Improvements
- Adapt device recognition to the Home Assistant 2026.9 registry changes by preferring Home Assistant's stable device model identifier for supported UniFi access points, switches, gateways, and bridges.
- Prepare for the Home Assistant 2027.8 removal of `config_entries` by using `config_entry_id` as its replacement, while retaining `config_entries` as a fallback for older Home Assistant versions.

### ✨ Hints

If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal or buy me a coffee.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

<a href="https://www.buymeacoffee.com/bluenazgul" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" style="height: 60px !important;width: 217px !important;" ></a>

## [v0.8.4]

### 🐛 Bug Fixes
- Recognize the `UACCMPOEAF` model identifier reported by the UniFi Network integration as a Device Bridge (`UDB`) instead of rendering it as a generic round access point, and expose its discovered Ethernet/PoE port controls.
- Restore the port choices for the optional 10 Mbit/s link-speed trust setting when a device layout only reports its port count.

### ✨ Improvements
- Make the 10 Mbit/s link-speed trust port selector collapsible so large devices no longer fill the card editor with port buttons by default.
- Add an optional, collapsible editor setting for purely visual connected-port LED blinking with a configurable interval and no effect on link detection or controls.
- Allow RJ45 and SFP link LEDs to be enabled independently and use separate sliders from 1 to 10 blinks per second (default 5); disabling both also disables the main blink option, while the shared legacy speed setting remains supported.
- Translate all port LED animation controls into every language currently available in the card.
- Restore consistent vertical spacing between editor fields, including the port LED animation and 10 Mbit/s link-speed options.

### ✨ Hints

I try to save money to get an Cloud Gateway Max in future to replace my Cloud Gateway Ultra, maybe then i could be able to add more feature to the card.

If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal or buy me a coffee.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

<a href="https://www.buymeacoffee.com/bluenazgul" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" style="height: 60px !important;width: 217px !important;" ></a>

## [v0.8.3]

### 🐛 Bug Fixes
- Fix PoE controls and power telemetry being hidden for port 4 of the Cloud Gateway Fiber.
- Keep port detail headings limited to the actual discovered port name instead of appending the localized telemetry type.

### ✨ Improvements
- Add a `port_name` YAML mapping for custom names in port tooltips and detail headings while preserving front-panel port numbers.

### ✨ Hints

I try to save money to get an Cloud Gateway Max in future to replace my Cloud Gateway Ultra, maybe then i could be able to add more feature to the card.

If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal or buy me a coffee.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

<a href="https://www.buymeacoffee.com/bluenazgul" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" style="height: 60px !important;width: 217px !important;" ></a>

## [v0.8.2]

### 🐛 Bug Fixes
- Show all four SFP+ ports on the USW Pro HD 24 and USW Pro HD 24 PoE.
- Treat CPU temperature and device temperature as alternative temperature telemetry in the editor, avoiding a missing-telemetry warning when either sensor is available.

### ✨ Improvements
- Open the selected Home Assistant device page when the model and firmware line is clicked, making disabled UniFi entities easier to access.
- Add an optional dynamic port-details mode that starts with no selected port and toggles details by clicking a port.

### ✨ Hints

I try to save money to get an Cloud Gateway Max in future to replace my Cloud Gateway Ultra, maybe then i could be able to add more feature to the card.

If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal or buy me a coffee.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

<a href="https://www.buymeacoffee.com/bluenazgul" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" style="height: 60px !important;width: 217px !important;" ></a>

## [v0.8.1]

### 🐛 Bug Fixes
- Correct the legacy UniFi board identifiers `U7LR`, `U7IW`, and `U7MSH` to UAP AC LR, UAP AC In-Wall, and UAP AC Mesh, while keeping the current U7 LR (`G7LR`), U7 In-Wall (`UAPA6A5`), and descriptive U7 Mesh model on their own designs.
- Fix the UniFi 5G device display content scaling when compact AP cards are narrowed, and place its uptime value below the label so it fits the display.
- Resolve the descriptive `UAP AC Mesh Pro` model name before the broader AC Mesh alias so it keeps the outdoor-panel design.
- Resolve the descriptive `Device Bridge Switch` model name to `UDBSWITCH` instead of falling through to the base Device Bridge enclosure.
- Re-evaluate duplicate telemetry sensors as Home Assistant states change instead of keeping an unavailable sensor selected from the initial card load.
- Prefer the UniFi telemetry entity with a currently usable Home Assistant state when duplicate registry candidates exist.
- Allow genuine 10 Mbit/s RJ45 connections to opt out of ghost-link protection on selected ports through `trust_link_speed_ports` and the card editor, with consistent link status text throughout the card.
- Recognize the U7 Outdoor (`UKPW`) and U7 Pro Outdoor (`UAPA6B0`) controller identifiers and render both devices with a dedicated outdoor enclosure and lower status LED.
- Map additional raw UniFi AP identifiers for the UAP XG, nanoHD, AC Mesh Pro, U6 Mesh, U7 In-Wall, U7 Pro XGS, E7 Campus, and BaseStation XG to their existing device layouts.

### ✨ Improvements
- Render confirmed non-round AP, mesh, extender, outdoor panel, sector, and bridge models with reusable scalable HTML/CSS enclosure families while retaining the round fallback for unknown APs.
  - Mesh column: FlexHD uses the same tall rounded enclosure as U6 Mesh and U7 Mesh, with LED status shown by the illuminated ring around the top cap.
  - Antenna mesh: UAP-Outdoor5.
  - AC Mesh: UAP AC Mesh uses a slim capsule enclosure with two long angled antennas.
  - U6 Mesh Pro: U6 Mesh Pro uses a narrow rectangular enclosure with a horizontal front LED.
  - Outdoor panel: UAP AC Mesh Pro and UK Ultra.
  - Extender: BeaconHD and U6 Extender.
  - Device Bridge Pro Sector: UDB-Pro-Sector uses a tall rounded sector enclosure without a front LED.
  - Building Bridge: UBB and UBB XG use a circular enclosure with LED status shown only as an edge glow.
  - Device Bridge: UDB uses a tall enclosure with five vertical front status LEDs and an upper antenna connector.
  - Device Bridge IoT: UDB-IoT uses a compact enclosure with five vertical front status LEDs and a tall upper antenna.
  - Device Bridge Pro: UDB-Pro uses a circular enclosure with LED status shown only as an edge glow.
  - Bridge: U-AirWire and Device Bridge Switch.
  - E7: E7, U7 Enterprise, and E7 Campus use a rounded-square enclosure and show LED status as an edge glow rather than a front LED.
  - E7 Audience: E7-Audience uses a wide rounded enclosure with a lower center connection and LED status shown only as an edge glow.
  - WiFi BaseStation XG: UWB-XG uses a wide rounded enclosure with lower antenna connections and LED status shown as an edge glow.
- Validate AP design names statically in the model registry while preserving the existing round, In-Wall, U7 Outdoor, integrated-port, and 5G Backup behavior.
- Keep every new shaped AP enclosure fully visible in normal and compact layouts, including external antennas and tall device bodies.
- Apply the existing AP size setting (`ap_scale`, 25–140%) consistently to every new shaped design in both normal and compact layouts, matching the `ap-disc` behavior.


### ✨ Hints

I try to save money to get an Cloud Gateway Max in future to replace my Cloud Gateway Ultra, maybe then i could be able to add more feature to the card.

If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal or buy me a coffee.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

<a href="https://www.buymeacoffee.com/bluenazgul" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" style="height: 60px !important;width: 217px !important;" ></a>

## [v0.8.0]

### 🐛 Bug Fixes
- Fix compact AP panels being pushed down in stretched cards while preserving their configured size, and keep the AP portion of combined In-Wall cards compact on narrow cards.
- Complete the integrated-port editor translations, localize port labels throughout the editor, and recognize Home Assistant locale codes that use underscores or the locale object.
- Localize the uptime label on the UniFi 5G Backup display instead of always showing the English label.
- Keep switch panels to the white and silver/dark UniFi hardware colors while preserving configured label colors.
- Re-render the front panel when the number of ports that fit in a row changes. A card widened after its first paint kept the packing of the narrower one.
- Fill the grid cell a sections view assigns, so cards in one row share the row height. The host element was inline and kept its content height, which left a row of cards with ragged bottom edges. The slack collects between the header and the front panel, so the panels, port details and buttons of one row line up even when a device reports fewer telemetry lines.
- Keep the PoE toggle on ports that carry a name in the UniFi controller. The `poe-<mac>_<port>` unique_id prefix was not recognized, so the toggle was dropped for every port whose entity_id no longer contains `port_<n>`. The PoE power reading and the power cycle button have their own prefixes and were not affected.
- Render the Dream Wall (`UDW`) as an integrated WiFi gateway with 12 PoE LAN ports, its 2.5 GbE WAN, and two SFP+ ports; show its client sensor when Home Assistant exposes it.
- Periodically refresh device metadata so telemetry entities that appear after Home Assistant starts no longer require a Home Assistant or card restart.
- Add a layout selector for the Dream Wall and compatible In-Wall devices with combined Switch/Gateway + AP (default), network-only, and AP-only views.

### ✨ Improvements
- Add UniFi 5G Backup (UMBBE634) recognition with a dedicated AP-style HTML rendering that shows uptime plus CPU/RAM activity on the device display.
- Add a dedicated, scalable HTML-rendered device design for legacy and current UniFi Wall/In-Wall APs and the U6 Extender while keeping other access points round; discovered integrated switch ports and their actions/details remain optional.
- Add an editor/YAML toggle to disable integrated ports on compatible APs and keep the previous AP-only rendering.
- Size a switch or gateway card by the width its front panel actually needs, instead of always requesting the full section width. Set `grid_options` on the card to override.
- A special slot may name the port row it sits beside, so SFP cages and WAN ports render next to the RJ45 block rather than above it. Applied to the US-24-250W, the UDM Pro, the US-16-XG and the USW Ultra 60W. The UDM Pro and the USW Ultra 60W panels change through this. Models without a `row` on their slots render as before.
- Draw the US-24-250W as two rows of twelve and the UDM Pro as two rows of four, matching their front panels.
- Draw the USW Pro Max 48 and USW Pro Max 48 PoE as three rows of sixteen. Ubiquiti's own front panel data groups them by sixteen, not twelve.
- Add the US-24-250W (`US24P250`). It resolved as a USW 24 PoE, whose PoE range covers ports 1 to 16, and therefore lost the PoE controls on ports 17 to 24. This model carries PoE on all 24 ports.
- Add the US-16-XG (`USXG`) with its 12 SFP+ and 4 RJ45 ports. It had no entry and fell back to a generic 16 port RJ45 grid.
- Map the `U7LT` and `U7HD` access point model codes to UAP AC Lite and UAP HD.
- Support Home Assistant Sections resizing: Switch/Gateway views request the full section width, AP-only views retain a 12-column automatic-height size, and declared multi-row device layouts are preserved instead of being forced to eight ports per row.


### ✨ Hints

I try to save money to get an Cloud Gateway Max in future to replace my Cloud Gateway Ultra, maybe then i could be able to add more feature to the card.

If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

## [v0.7.9]

### 🐛 Bug Fixes
- Show the UniFi device restart button when its Home Assistant entity ID has been renamed or localized by resolving its stable `device_restart-<mac>` unique ID and language-neutral device-class metadata.
- Detect renamed or localized UniFi port sensors and switches through their stable port unique IDs.

### ✨ Hints

I try to save money to get an Cloud Gateway Max in future to replace my Cloud Gateway Ultra, maybe then i could be able to add more feature to the card.

If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

## [v0.7.8]

### 🐛 Bug Fixes
- Ignore uptime, last-seen, timestamp, date, and duration sensors when selecting header temperature telemetry.
- Show unavailable header telemetry metrics in the editor when a selected device does not provide them.

### ✨ Hints

I try to save money to get an Cloud Gateway Max in future to replace my Cloud Gateway Ultra, maybe then i could be able to add more feature to the card.

If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

## [v0.7.7]

### ✨ Improvements
- Add editor controls for button theme/default/custom colors, including separate button background and text/icon colors.
- Ask for confirmation before disabling a switch port from the port detail panel to prevent accidental shutdowns.
- Document all currently supported YAML color/button keys and add missing localized labels for button color editor controls.

### ✨ Hints

I try to save money to get an Cloud Gateway Max in future to replace my Cloud Gateway Ultra, maybe then i could be able to add more feature to the card.

If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

## [v0.7.6]

### 🐛 Bug Fixes
- Add missing localized labels for header telemetry entity warnings across all supported card languages.
- Recognize Home Assistant Core UniFi device uptime/client/status sensors by their stable `device_*` unique IDs when localized entity IDs do not expose usable English names.
- Detect device uptime, client count, and status sensors by stable Home Assistant translation keys/name metadata so localized entity IDs continue to work.
- Preserve device stat detection when device/entity names contain port-like tokens, while still avoiding port-level status sensors.
- Return Home Assistant entity suggestions with a `config` object containing the selected `device_id` while keeping the legacy top-level card type for compatibility.

### ✨ Hints

I try to save money to get an Cloud Gateway Max in future to replace my Cloud Gateway Ultra, maybe then i could be able to add more feature to the card.

If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

## [v0.7.5]

### ✨ Improvements
- Add Home Assistant 2026.6 Lovelace entity suggestions for likely UniFi entities and use Home Assistant entity-name formatting when available for visible client/device-tracker names.
- Add `show_telemetry` YAML/editor support to hide CPU, memory, and temperature telemetry rows from the card header.

### 🐛 Bug Fixes
- Refresh the card when discovered telemetry or port-state entities update even if those entities are hidden from the normal visible device entity list.
- Prefer Home Assistant Core UniFi telemetry identifiers (`device_cpu_utilization`, `device_memory_utilization`, `device_temperature`, CPU sub-temperature) so renamed/localized entities from the aiounifi-backed integration are matched more reliably.
- Detect disabled or hidden Home Assistant Core UniFi header telemetry sensors (`device_cpu_utilization`, `device_memory_utilization`, `device_temperature`, `device_sub_temperature`) in the editor warning.
- Fix AP uptime rendering for Home Assistant `device_class: uptime` timestamp sensors so the card displays and refreshes an elapsed duration instead of `2026.00`.
- Improve UniFi model recognition and same-family fallbacks for current devices reported by UniFi Network / aiounifi:
  - **Access points / bridges:** `G7LR`, `U7UKU`, `U6ENT`, `U6ENTIW`, `UAL6`, `UALR6`, `UAM6`, `UAP6`, `UAP6MP`, `U7-Pro-XG-Wall`, `U7-Pro-Outdoor`, `U7ENT` / `E7`, `E7-Campus`, `E7-Audience`, `UK-Ultra`, `UBB`, `UBB-XG`, `U-AirWire`, `UDB`, `UDB-IoT`, `UDB-Switch`, `UDB-Pro`, `UDB-Pro-Sector`.
  - **Gateways / routers:** `UDMENT` / `EFG`, `UDM-Pro-Max`, `UDM-Beast`, `UCG-Industrial`, `UX`, `UEX`, `UX7`, `UXG`, `UXGB`, `UXG-Fiber`, `UTR`, `UDR7`, `UDR-5G-Max`, `UDW`, `UXG-Max`.
  - **Switches:** `USWED35`, `USWED36`, `USWED37`, `USW-Flex-XG`, `US6XG150` / `US-XG-6POE`, `USW-WAN`, `USW-WAN-RJ45`, `USW-Mission-Critical`, `USW-Pro-XG-*`, `USW-Pro-HD-24*`, `ECS-*`.
 
### ✨ Hints

I try to save money to get an Cloud Gateway Max in future to replace my Cloud Gateway Ultra, maybe then i could be able to add more feature to the card.

If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

## [v0.7.2]

### 🐛 Bug Fixes
- Fix non-PoE USW Flex 2.5G 8 (`USWED36`) detection so ports 1-8 render as RJ45 and ports 9-10 render as special ports.
- Keep 10G RJ45 uplinks classified as RJ45 media while rendering SFP+ special ports as SFP media.

Fixes issue: #172

If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

## [v0.7.1]

### 🐛 Bug Fixes
- Map `USWED37` to the USW Flex 2.5G 8 PoE layout so ports 1-8 render as RJ45 and ports 9-10 render as special ports.



If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

## [v0.7.0]

### ✨ Improvements
- Add a dedicated “Change colors” editor step with live card preview, simple per-color picker plus manual value input, per-slot reset, and global reset-all action.
- Add optional YAML color keys for `title_color`, `telemetry_color`, `label_color`, `value_color`, `meta_color`, `port_label_color` and `special_port_label_color` to style special port labels (for example WAN and special-port detail titles).
- Improve color-step layout: move card transparency control above background color and add extra spacing for better readability.
- Add AP LED color fallback control `ap_led_color` (only enabled if non RGB LED).
- Add language coverage for Scandinavian locales (`sv`, `da`, `no`, `fi`) plus Polish (`pl`) and Czech (`cs`).

### 🐛 Bug Fixes
- Improve editor range/color input usability by committing on `change` (prevents picker/slider interruption while dragging or typing).
- Fix gateway classification for `USG-XG-8` / `UGWXG` aliases so gateway-specific behavior is applied reliably even without gateway-like names.
- Fix AP classification for legacy `U5O` (`UAP-Outdoor5`) aliases so these devices remain visible in the editor when capability signals are limited.
- Harden dynamic template rendering in card/editor by consistently escaping interpolated HTML text and attribute values (including warnings, gateway option labels, header/detail metrics, and entity-derived values).
- Guard custom element registration and Home Assistant `customCards` registration to prevent duplicate-definition errors and duplicate card-list entries when resources are loaded more than once.
- Fix correct detection of `UDM-SE` and more Gateways/Switches - this should fix false detection as AP 



If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

## [v0.6.7]

### ✨ Improvements
- Improved editor/card responsiveness during create/edit/save by increasing short-lived registry/device-context cache windows, reducing repeated reload delays.
- add AP compact header telemetry toggle to UI Editor

### 🐛 Bug Fixes
- Improve detection of legacy Switches and AccessPoints



If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

## [v0.6.6] - 2026-04-21

### 🐛 Bug Fixes
- Hotfix for legacy AP model detection so `UAP` / `UAP LR` aliases are resolved reliably (including legacy controller model keys like `BZ2` and `BZ2LR`).



If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

## [v0.6.5] - 2026-04-21

### ✨ Improvements
- Add AP-only `ap_compact_view` option with an editor checkbox to render AP cards in a compact side-by-side layout
- Hide the AP size slider while compact view is enabled and extend AP size range to 25–140 for normal AP view
- Add optional YAML flag `ap_compact_show_header_telemetry` to keep AP header telemetry visible in compact view

### 🐛 Bug Fixes
- Added per-model AP LED fallback colors so legacy models (`UAP`, `UAP-LR`, `UAP-Outdoor5`) use green when no LED RGB/color entity is available.
- Restore header telemetry discovery for switch/AP devices by resolving telemetry entities from the full device entity set.



If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

## [0.6.2] - 2026-04-20

### ✨ Improvements
- Include Respect explicit 'special_ports' config to allow show all ports in an single row (like Uplink (Port1) on USW-Flex-mini)
- Add force_sequential_ports option to disable odd/even port layout

### 🐛 Bug Fixes
- Included fixes from [PR #130](https://github.com/bluenazgul/unifi-device-card/pull/130): clear SFP sticky state when speed entity is absent or unavailable . Thanks to @DAE51D.



If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

## [0.6.1] - 2026-04-20

### 🐛 Bug Fixes
- Included fixes from [PR #125](https://github.com/bluenazgul/unifi-device-card/pull/125): stabilized SFP link-state handling and restored support for explicit row-layout behavior. Thanks to @DAE51D.



If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

## [0.6.0] - 2026-04-16

### ✨ Improvements
- Refactored sensor/entity handling to a device-registry + capability driven flow (identity/capability/unique_id/classify modules) for more robust detection across UniFi setups.
- Added odd/even RJ45 front-panel layout support for models that expose alternating row orientation hints.
- Added richer tooltip support:
  - AP uplink tooltip with wired/mesh context and peer details.
  - Port mouseover tooltip with client count/name hints (when available from HA entities).
- Added configurable per-card debug logging in browser console with colorized log output and YAML-configurable log levels (`log_level`, `debug`).

### 🐛 Bug Fixes
- Added RJ45 ghost-link guard so idle 10 Mbit reports without traffic/clients/PoE are no longer treated as connected.



If you see improvements, issues, or fixes, feel free to open an issue or create a pull request.

If you like this project and want to support my work, you can donate via PayPal.

<a href="https://www.paypal.me/bluenazgul">
  <img
    src="https://raw.githubusercontent.com/stefan-niedermann/paypal-donate-button/master/paypal-donate-button.png"
    alt="Donate with PayPal"
    width="220"
  />
</a>

## [0.5.91] - 2026-04-15

### ✨ Improvements
- Added new optional YAML key `rotate180` (`false` default / `true`) for switch and gateway front-panel rotation.
  - right-to-left row order,
  - special ports moved to the bottom,
  - rotated front-panel area aligned to the right.

## [0.5.90] - 2026-04-14

### ✨ Improvements
- Added an Uplink Info on AP Card to show the current Uplink Device of an AccessPoint

## [0.5.81] - 2026-04-14

### 🐛 Bug Fixes
- Refined SFP media detection to distinguish SFP, SFP+, and SFP28 based on explicit slot/entity hints.
- Avoided false SFP+ rendering for generic `10G` hints so 10GbE RJ45 ports are no longer misclassified as SFP+.
- Hardened fallback model/layout detection to reduce AP misclassification for unresolved gateway/switch-like devices.
- Confirmed UDM Pro SE alias handling (`UDMSE` → `UDMPROSE`) remains active for gateway detection/layout mapping.

## [0.5.80] - 2026-04-13

### ✨ Improvements
- Added optional header metric for a generic device temperature sensor (shown only when available and valid).
- Improved metric rendering to avoid duplicate header entries when multiple metric slots resolve to the same entity.
- Added translation key for the new temperature metric across all existing language blocks.

### 🐛 Bug Fixes
- Fixed special-port link detection so only SFP/SFP28 special slots prefer live RX/TX traffic over negotiated link speed, preserving ghost-link protection without forcing WAN/WAN2/uplink into traffic-only evaluation.
- Fixed gateway WAN/WAN2 override remapping to retain entities when a selected special slot (for example UDR7 SFP+ WAN) is resolved by key, preventing false `no_link` on mapped WAN special ports with valid link/traffic sensors.
- Fixed accidental disabled WAN2/LAN2 on USG3P.
- Fixed SFP connector rendering so SFP/SFP+ ports keep SFP-style visualization based on slot metadata and no longer fall back to RJ45 styling in override/selection edge cases.

## [0.5.7] - 2026-04-13

### ✨ Improvements
- Added missing `USM8P60`, `USM8P210`, `USM8P` alias handling for USW Ultra Switches

### 🐛 Bug Fixes
- complete UniFi port telemetry mapping and SFP/PoE behavior polish PR [#93](https://github.com/bluenazgul/unifi-device-card/pull/93) thanks to @DAE51D
- Fixes: Idle ports show as connected due to 10 Mbit/s ghost link speed Issue [#81](https://github.com/bluenazgul/unifi-device-card/issues/81) thanks to @DAE51D

## [v0.5.6] - 2026-04-12

### ✨ Improvements
- Added explicit non-PoE `USW Pro Max 16` (`USPM16`) model mapping and switch classification, including 16x RJ45 + 2x SFP+ port layout fallback.
- Improved `USW-24` / `USW-48` fallback model resolution so generic identifiers now default to non-PoE variants, while explicit `...P`/`...PoE` identifiers still resolve to PoE models.
- Added missing `SWITCHPRO48` alias handling (plus `SWITCHPRO24`/`SWITCHPRO48` fallback port-count inference) for better alignment with alternate UniFi/aiounifi naming variants.
- Added additional alias support checks from recent device reports: `U7MSH`/`U7MESH` → `U7 Mesh` AP model and `USL24PB`/`USL48PB` → PoE switch variants.
- Improved port-entity detection regex for LAN/ETH/SFP identifiers with compact numbering (for example `lan1`/`eth1`) to better detect active ports on devices like `USG-3P` (`UGW3`) when entity naming differs.
- Extended shared port-id detection used by switch/gateway classification and telemetry heuristics to also recognize `lan1`/`eth1`/`sfp1` naming variants (not only `_port_#`), reducing model-specific edge cases.

## [v0.5.5] - 2026-04-12

### ✨ Improvements
- Added dedicated model recognition and layouts for additional UniFi switch families: Pro Max 16/24/48 (including PoE variants), Enterprise XG 24, and USW Industrial.
- Added dedicated gateway recognition/layouts for Dream Machine (`UDM`) and Dream Router (`UDR`) with explicit WAN mapping.
- Expanded AP model recognition with dedicated aliases for `U7 Pro XG`, `U7 Pro XGS`, and `U6 Mesh Pro`.
- Extended helper-side type detection lists so newly added model keys are classified consistently as switch/gateway in editor and card context loading.
- Added static PoE-In uplink mappings in model registry for known PoE-In switches (including Flex/Flex Mini/Flex 2.5G and Ultra families).
- Corrected Flex-family uplink ports: `USMINI` → port 1, `USWFLEX25G5` → port 5, `USF5P` → port 1, `USWFLEX25G8`/`USWFLEX25G8POE` → port 9.

## [v0.5.4] - 2026-04-12

### 🐛 Bug Fixes
- Fixed UDR7 (`UDM67A (UDR7)`) model recognition so devices containing both `UDM67A` and `UDR7` are still resolved as UDR7 where appropriate.
- Improved UDR7 / UDM-Pro (`UDMPRO`) disambiguation for `UDM67A`-based identifiers in device detection and layout selection.
- Fixed UDR7 SFP (port 5) rendering when used as WAN special port so it keeps SFP visualization instead of falling back to RJ45.
- Preserved physical special-port identity during WAN/WAN2 remapping to avoid wrong connector type display and link-status confusion on remapped special ports.
- Improved UDMPROSE/UDMSE active-port discovery by accepting additional aiounifi-style port entity patterns (for example `*_lan_*` / `*_eth_*` / `*_sfp_*`) in port extraction and port-entity classification.

## [v0.5.3] - 2026-04-12

### 🐛 Bug Fixes
- Included fixes from [PR #70](https://github.com/bluenazgul/unifi-device-card/pull/70): normalized link-speed unit handling for port LED status and improved connected-link detection for low negotiated speeds.
- Added model alias detection for `UDM67A` so devices exposed as `UDM67A (UDR7)` are resolved to `UDR7` correctly.
- Added fallback port-count inference for `UDM67A` to keep Dream Router 7 detection at 5 total ports even when only the alias is present.

## [v0.5.2] - 2026-04-12

### 📚 Documentation
- Added README YAML guidance for `port_*: sensor.*_link_speed` fallback remapping when automatic assignment breaks after port renaming.
- Added a compact troubleshooting checklist for failed manual `port_*` remapping.
- Clarified troubleshooting validation to use Home Assistant **Developer Tools → States** for device-specific sensor verification.
- Added README bug-report guidance for new/unsupported devices (device name, model ID, RJ45/SFP port counts, and useful entity examples) to support clean model mapping.

## [v0.5.1] - 2026-04-11

### ⚠️ Breaking / behavior change
- Updated 16-port and 24-port default front-panel row layouts to contiguous ordering (16p: `1-8 / 9-16`, 24p: `1-8 / 9-16 / 17-24`). Existing cards keep working, but visual port placement changed compared to previous odd/even and 4×6 layouts.

### ✨ Improvements
- Added editor controls for front panel visibility and ports-per-row override, so these values are written to card YAML config.
- Updated fallback and known 24-port switch layouts to use the 3×8 front-panel arrangement.
- Added editor sliders for `port_size` (switch/gateway) and `ap_scale` (AP mode), both persisted to YAML config.
- Unified special and numbered switch/gateway port visual size so both use the same base port size.
- Reduced AP panel top/bottom spacing and kept AP visual centered with scalable AP size.
- `show_panel: false` now renders switch/gateway frontpanel backgrounds transparent instead of retaining the device color.
- Editor now shows the AP scale slider only for AP devices, and the port size slider only for switch/gateway devices.
- AP panel height now scales with the configured AP size so changing `ap_scale` adjusts both device size and AP section height.
- Added `edit_special_ports` + `special_ports` configuration support for switch/gateway cards, including YAML persistence and editor controls.
- Moved WAN/WAN2 selector visibility under “Edit special ports” to keep the editor cleaner (WAN roles are treated as part of special-port editing).
- Replaced multi-select special-port editing with click-to-toggle port chips (no CMD/CTRL modifier needed).

### 🐛 Bug Fixes
- Fixed editor warning-message flicker by avoiding repeated warning checks on every Home Assistant state refresh when the selected device did not change.
- Ensured `ports_per_row` layout overrides are applied consistently in both card rendering and editor context loading.
- Added model alias detection for `USWED35` so it resolves to `USW Flex Mini 2.5G` (`USWFLEX25G5`) instead of a generic switch.
- Improved front-panel sizing behavior so default port size no longer forces overly wide layouts on narrow cards (auto-fit applies when `port_size` is not explicitly set; explicit slider/YAML values keep their exact size).
- Added row-cap fallback on narrow cards: when configured columns do not fit, rows are repacked to the maximum visible column count so ports stay fully visible without horizontal scrolling.
- Added additional AP model/alias detection for `U6 Extender` (`U6EXTENDER`), `U7 In-Wall` (`U7IW`), `U7 LR` (`U7LR`), and `U7 Lite` (`U7LITE`) to improve reliable AP recognition in Home Assistant naming variants.
- Fixed UniFi device-list filtering so APs (including `U6 Pro`) are no longer dropped when they are linked to the UniFi config entry but expose only weak/partial entity signals.
- Fixed editor focus handling so text fields and sliders keep focus while typing/dragging instead of losing focus after each config change.
- Fixed special-port editing so existing special ports are preselected when edit mode is enabled and can be deselected to render as normal ports again.
- Ensured all ports remain visible exactly once when switching ports between special and numbered areas (no duplicates, no disappearing ports).
- Ensured setting `wan_port`/`wan2_port` in YAML automatically enables and persists `edit_special_ports`.

## [v0.4.7] - 2026-04-10

### ✨ Improvements
- Added dedicated model support for USW Flex 2.5G 5 (`USWFLEX25G5`) in the card layouts and device detection

## [v0.4.6] - 2026-04-10

### ✨ Improvements
- Added dedicated model support for USW Flex 2.5G 8 PoE (`USWFLEX25G8POE`) with 9 RJ45 ports, 1 SFP uplink slot, and PoE range handling (ports 1-9)
- Updated Dream Router 7 (`UDR7`) layout to 5 total ports (3 LAN + RJ45 WAN + SFP+ WAN) with RJ45 port 4 as default WAN

### 🐛 Bug Fixes
- Corrected fallback port-count inference for `USWFLEX25G8POE` (10 ports total) and `UDR7` (5 ports total)

## [v0.4.5] - 2026-04-10

### ✨ Improvements
- Added model detection and dedicated gateway layout support for Dream Router 7 (`UDR7`)
- Added broad UniFi Access Point model mapping and assignment (`UAP*`, `U6*`, `U7*`, `E7*`, `UWB*`) in model registry/device resolution
- Only one single AP Style used for all kind of APs
- Improved AP detection heuristics in helper logic to better classify APs even with varying model/entity naming
- Added AP-specific card UI behavior updates (localized uptime/clients labels, transparent HA-like AP card background behavior)
- Updated editor/device support wording to include Access Points

### 🐛 Bug Fixes
- Improved AP online-state and AP telemetry/entity pattern matching for mixed naming schemes from Home Assistant/UniFi integration

## [v0.4.1] - 2026-04-09

### ✨ Improvements
- Added optional display-name toggle in the editor
- Display name is enabled by default and can be hidden via checkbox
- Display name now updates correctly when switching devices in the editor as long as it was not manually overridden
- Added optional header telemetry rows for CPU utilization, CPU temperature, and memory utilization
- Header telemetry rows are only shown when matching sensor entities exist and provide valid values
- Added reboot button in the card header next to the online port status
- Improved editor loading by de-duplicating in-flight device/entity/config-entry requests
- Improved front-panel rendering so ports look more like real RJ45 network ports instead of USB-style slots
- Improved SFP/SFP+ port appearance so uplink ports are visually distinguishable from RJ45 ports

### 🐛 Bug Fixes
- Prevented header telemetry rows from rendering empty placeholder values when sensors are missing
- Fixed device name handling so the initially selected device name does not remain permanently when changing to another device
- Reduced delays when UniFi devices are loaded in the editor
- Fix US-8-60W PoE Port detection

## [v0.3.7] - 2026-04-08

### ✨ Features
- Added support for USC8  → 8 Port Switch

## [v0.3.6] - 2026-04-08

### 🐛 Bug Fixes
- Fixed incorrect link status detection on ports reporting `10 Mbit/s`
- Fixed WAN port selection on gateway devices
- Fixed port remapping so reassigned WAN/WAN2 ports are shown correctly

### 🐛 known Bug
- in some cases slow Card rendering when changed WAN and WAN2 (help needed)

## [0.3.0] - 2026-04-07

### ✨ Features
- Added support for new devices (including correct model identification and naming)
  - US68P → USW Enterprise 8 PoE
  - US624P → USW Enterprise 24 PoE
  - US648P → USW Enterprise 48 PoE
  - USL8A → USW Aggregation
  - USAGGPRO → USW Pro Aggregation
  - USF5P → USW Flex
  - US8P150 → UniFi Switch 8 150W
  - US24PRO → USW Pro 24 PoE
  - US48PRO → USW Pro 48 PoE
  - US48PRO2 → USW Pro 48
  - USL16P → USW 16 PoE (Gen2)
  - USL24 → USW 24 (Gen2)
  - USL24P → USW 24 PoE (Gen2)
  - USL48 → USW 48 (Gen2)
  - USL48P → USW 48 PoE (Gen2)
  - UXGPRO → UXG-Pro
  - UXGL → UXG-Lite
  - UDMPROSE → UDM SE
  - UGW3 → UniFi Security Gateway
  - UGW4 → USG Pro 4

### 🐛 Bug Fixes
- Improve device detection
- Improve port detection
- Improve PoE port detection

## [v0.2.9] - 2026-04-07

### 🐛 Bug Fixes

- **clean rollback to stable 0.2.8 baseline**

## [v0.2.8] - 2026-04-06

### ✨ new Feature

- **first try to make the WAN Port selectable on Gateways**

## [v0.2.7] - 2026-04-06

### 🐛 Bug Fixes

- **Solve issue that UCG-U shows 6 LAN Ports but only has 5**

## [v0.2.5] - 2026-04-06

### 🐛 Bug Fixes

- **should fix WAN Port isues** if not i could need help here

- **maybe Theme fixing** if not i could need help here

## [v0.2.3] - 2026-04-06

### 🐛 Bug Fixes

- **Improved port link detection** — PoE no longer counts as a standalone link signal. Ports with RX/TX sensors at exactly `0` are now treated as offline unless another valid signal is present.

- **Power cycle button as conditional link hint** — On PoE-capable ports, an available power cycle button can now be used as an additional link hint when the PoE switch is enabled. This helps detect connected PoE devices more reliably.

- **Improved WAN port detection** — Gateway WAN entities using patterns such as `*_wan_port_*` are now detected more reliably, improving support for devices like the Cloud Gateway Ultra.

---

### ✨ Editor Improvements

- **Disabled or hidden entity warning for selected device** — The card editor now checks only the currently selected device for relevant UniFi entities that are disabled or hidden and shows a warning if this may affect card behavior.

- **Entity type summary in editor** — The warning groups affected entities by type, such as port switches, PoE controls, PoE power sensors, link speed sensors, RX/TX sensors, and power cycle buttons.

---

### 🧭 Troubleshooting Improvements

- **Better visibility of Home Assistant entity issues** — The editor now helps identify when missing controls or incomplete telemetry are caused by disabled or hidden UniFi entities in Home Assistant.

## [v0.2.2] - 2026-04-06

### 🐛 Bug Fixes

- **Card Background should use HA settings now**

## [v0.2.1] - 2026-04-06

### 🐛 Bug Fixes

- **Port link detection via PoE power and RX/TX traffic** — Ports without a usable link entity or speed sensor fallback could still be shown as offline even though they were actively powering a PoE device or carrying traffic. Link detection now also treats `poe_power > 0` and active RX/TX throughput as valid link signals.

- **False online state on WAN/SFP special ports** — Special WAN/SFP slots could report a false online state from negotiated speed alone, even when no real traffic was present. If RX/TX traffic entities are available, live traffic is now used as the decisive signal for these ports.

- **Disabled entities no longer create broken controls** — Home Assistant can expose entities disabled by the integration that have no live state in `hass.states`. These are now filtered out before rendering so missing or non-functional port/PoE buttons are no longer shown.

- **WAN/SFP slots on UDM Pro and UDM SE** — Special WAN/SFP slots were not correctly resolved to their underlying discovered ports and therefore appeared empty or offline. Special slots now resolve by real port number and are excluded from the normal numbered grid to prevent duplicate rendering.

- **Renamed port entities now resolve correctly** — Renamed port entities without `_port_N` in the `entity_id` could no longer be mapped back to a physical port. Missing `unique_id` values are now fetched on demand and used as an additional fallback for port number extraction.

- **RX/TX throughput formatting** — Numeric throughput values are now rounded to two decimal places for cleaner display.

---

### ✨ New Devices

- **US 16 PoE 150W (`US16P150`)** — Added dedicated model handling with a dual-row layout and SFP uplink slots.

- **USW Pro 24 (`US24PRO2`)** — Added dedicated model handling with a six-grid layout and SFP+ uplink slots.

---

### 🎨 UI / Visual Changes

- **USW 24 PoE layout** — Updated from `dual-row` (2 × 12) to `six-grid` (4 × 6) for a more accurate front panel representation.

- **Optional card background color** — The outer card background now defaults to the Home Assistant card background and can optionally be overridden via `background_color` in the card configuration/editor.

---

## [v0.2.0] - 2026-04-06

### 🐛 Bug Fixes

- **Port discovery for renamed entities** — Home Assistant 2022.6+ no longer includes `unique_id` in the WebSocket entity registry list. Port numbers for renamed port entities could no longer be resolved, causing ports to appear without data. Missing `unique_id`s are now fetched on demand via `config/entity_registry/get` and patched in before port discovery runs.

- **UDM Pro port count & special slots** — Port count corrected from 8 to 11. WAN/SFP special slots now carry explicit port numbers (9, 10, 11) so they are resolved from real port data instead of relying on fragile key matching. Slot keys updated to `wan`, `sfp_1`, `sfp_2`.

- **Special port online detection** — WAN and SFP uplink ports no longer show a false "online" state caused by stale link-speed sensors. If RX/TX bandwidth sensors are available, live traffic is used to determine whether the port is actually carrying data.

- **PoE status for ports without a switch entity** — Ports that expose only a `poe_power` sensor (no toggle switch) now correctly show PoE power consumption. The PoE toggle button is hidden for these ports instead of appearing non-functional.

- **Special slot port-label in detail panel** — Custom port labels (`port_label`) are now also shown for special slots (WAN, SFP) in the detail panel, not only for numbered ports.

- **Sensor value formatting** — Numeric sensor states are now rounded to two decimal places (e.g. `1.23 Mbit/s` instead of `1.2345678 Mbit/s`).

- **Special ports excluded from numbered port grid** — Ports that are mapped to a special slot by port number are now correctly excluded from the regular port grid to avoid duplicate rendering.

---

### ✨ New Devices

- **US 16 PoE 150W (`US16P150`)** — 16 RJ45 PoE ports in a dual-row layout (2 × 8) plus two dedicated SFP uplink slots (ports 17 & 18). Model aliases `US16P` and `US16P150` are both recognized.

- **USW Pro 24 (`US24PRO2`)** — 24 RJ45 ports in a six-grid layout (4 × 6) plus two dedicated SFP+ uplink slots (ports 25 & 26). Recognized via model strings `US24PRO2`, `US24PRO`, and `USWPRO24`.

---

### 🎨 UI / Visual Changes

- **USW 24 PoE layout** — Switched from a `dual-row` (2 × 12) layout to `six-grid` (4 × 6) for a more accurate representation of the physical front panel.

- **Port LED — PoE indicator** — The separate orange PoE LED has been replaced with a subtle ring highlight (`box-shadow`) on the link LED when PoE is active. This matches the visual style of real UniFi switches where a single LED indicates both link and PoE state through color and brightness rather than a second indicator. The PoE state remains fully visible in the port detail panel.

- **Port LED alignment** — LEDs are now centered within the port button instead of being spread to the edges.
