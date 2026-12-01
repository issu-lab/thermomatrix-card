import {
  html,
  LitElement,
  nothing,
  type PropertyValues,
  type TemplateResult,
} from "lit";
import { keyed } from "lit/directives/keyed.js";
import { thermoMatrixStyles } from "./styles";
import { getThermoMatrixEntitySuggestion } from "./card-suggestion";
import {
  discoverThermoPilotStatusEntity,
  selectNumericPower,
  selectStatusEntity,
  StatusDiscoveryCache,
  type EntityRegistryEntry,
} from "./status-discovery";
import type {
  HassEntity,
  HomeAssistant,
  ThermoMatrixConfig,
} from "./types";

const VERSION = "1.5.1";
const WORKING_ACTIONS = new Set(["heating", "cooling", "drying", "fan"]);
const WHEEL_CHARACTERS = [" ", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];

const MODE_META: Record<string, { icon: string; color: string }> = {
    off: { icon: "mdi:power", color: "#94a3b8" },
    heat: { icon: "mdi:fire", color: "#f97316" },
    cool: { icon: "mdi:snowflake", color: "#1d4ed8" },
    dry: { icon: "mdi:water-percent", color: "#10b981" },
    fan_only: { icon: "mdi:fan", color: "#0891b2" },
    auto: { icon: "mdi:thermostat-auto", color: "#8b5cf6" },
    heat_cool: { icon: "mdi:autorenew", color: "#8b5cf6" },
  };

const DARK_MODE_COLORS: Record<string, string> = {
  off: "#94a3b8",
  heat: "#E36304",
  cool: "#007AF1",
  dry: "#00A878",
  fan_only: "#00A7C4",
  auto: "#A855F7",
  heat_cool: "#A855F7",
};

const SEGMENTS: Record<string, string> = {
  "0": "abcdef",
  "1": "bc",
  "2": "abdeg",
  "3": "abcdg",
  "4": "bcfg",
  "5": "acdfg",
  "6": "acdefg",
  "7": "abc",
  "8": "abcdefg",
  "9": "abcdfg",
  "-": "g",
};

const LETTERS: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
  G: ["01111", "10000", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  N: ["10001", "11001", "11001", "10101", "10011", "10011", "10001"],
  I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  W: ["10001", "10001", "10001", "10101", "10101", "10101", "01010"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
};

const PRESET_META: Record<string, { icon: string; color: string }> = {
  none: { icon: "mdi:hand-back-right", color: "#c026d3" },
  home: { icon: "mdi:home", color: "#1d4ed8" },
  away: { icon: "mdi:bag-checked", color: "#94a3b8" },
  sleep: { icon: "mdi:sleep", color: "#8b5cf6" },
  comfort: { icon: "mdi:sofa", color: "#10b981" },
  eco: { icon: "mdi:leaf", color: "#16a34a" },
};

const DARK_PRESET_COLORS: Record<string, string> = {
  none: "#D946EF",
  home: "#007AF1",
  away: "#94A3B8",
  sleep: "#9B5DE5",
  comfort: "#00A878",
  eco: "#22C55E",
};

type Language = "en" | "it" | "es" | "fr" | "de" | "pt";
type TranslationKey =
  | "loading" | "unavailable" | "environment" | "target" | "consumption"
  | "off" | "heat" | "cool" | "dry" | "fan_only" | "auto" | "heat_cool"
  | "none" | "home" | "away" | "sleep" | "comfort" | "eco";

const TRANSLATIONS: Record<Language, Record<TranslationKey, string>> = {
  en: { loading: "Loading…", unavailable: "Unavailable", environment: "ROOM", target: "TARGET", consumption: "POWER", off: "Off", heat: "Heat", cool: "Cool", dry: "Dry", fan_only: "Fan", auto: "Auto", heat_cool: "Auto", none: "Manual", home: "Home", away: "Away", sleep: "Sleep", comfort: "Comfort", eco: "Eco" },
  it: { loading: "Caricamento…", unavailable: "Non disponibile", environment: "AMBIENTE", target: "TARGET", consumption: "CONSUMO", off: "Spento", heat: "Caldo", cool: "Freddo", dry: "Deumidifica", fan_only: "Ventola", auto: "Auto", heat_cool: "Auto", none: "Manuale", home: "Casa", away: "Assente", sleep: "Notte", comfort: "Comfort", eco: "Eco" },
  es: { loading: "Cargando…", unavailable: "No disponible", environment: "AMBIENTE", target: "OBJETIVO", consumption: "CONSUMO", off: "Apagado", heat: "Calor", cool: "Frío", dry: "Deshumidificar", fan_only: "Ventilador", auto: "Auto", heat_cool: "Auto", none: "Manual", home: "Casa", away: "Ausente", sleep: "Noche", comfort: "Confort", eco: "Eco" },
  fr: { loading: "Chargement…", unavailable: "Indisponible", environment: "AMBIANCE", target: "CIBLE", consumption: "PUISSANCE", off: "Arrêt", heat: "Chauffage", cool: "Froid", dry: "Déshumidifier", fan_only: "Ventilateur", auto: "Auto", heat_cool: "Auto", none: "Manuel", home: "Maison", away: "Absent", sleep: "Nuit", comfort: "Confort", eco: "Éco" },
  de: { loading: "Laden…", unavailable: "Nicht verfügbar", environment: "RAUM", target: "ZIEL", consumption: "LEISTUNG", off: "Aus", heat: "Heizen", cool: "Kühlen", dry: "Entfeuchten", fan_only: "Lüfter", auto: "Auto", heat_cool: "Auto", none: "Manuell", home: "Zuhause", away: "Abwesend", sleep: "Nacht", comfort: "Komfort", eco: "Eco" },
  pt: { loading: "A carregar…", unavailable: "Indisponível", environment: "AMBIENTE", target: "ALVO", consumption: "CONSUMO", off: "Desligado", heat: "Aquecer", cool: "Arrefecer", dry: "Desumidificar", fan_only: "Ventoinha", auto: "Auto", heat_cool: "Auto", none: "Manual", home: "Casa", away: "Ausente", sleep: "Noite", comfort: "Conforto", eco: "Eco" },
};

const STATUS_LABELS: Record<Language, string> = {
  en: "STATUS",
  it: "STATO",
  es: "ESTADO",
  fr: "ÉTAT",
  de: "STATUS",
  pt: "ESTADO",
};

const STATUS_TRANSLATIONS: Record<Language, Record<string, string>> = {
  en: { online: "ONLINE", initializing: "STARTING", activating: "STARTING", starting: "STARTING", turning_off: "STOPPING", stopping: "STOPPING", waiting: "WAITING", retrying: "RETRY", idle: "IDLE", standby: "IDLE", cooling: "COOLING", heating: "HEATING", drying: "DRYING", dehumidifying: "DRYING", off: "OFF", on: "ACTIVE", active: "ACTIVE", degraded: "DEGRADED", error: "ERROR", unknown: "UNKNOWN" },
  it: { online: "ONLINE", initializing: "AVVIO", activating: "AVVIO", starting: "AVVIO", turning_off: "ARRESTO", stopping: "ARRESTO", waiting: "ATTESA", retrying: "RIPROVA", idle: "ATTESA", standby: "ATTESA", cooling: "RAFFRESCA", heating: "RISCALDA", drying: "DEUMIDIFICA", dehumidifying: "DEUMIDIFICA", off: "SPENTO", on: "ATTIVO", active: "ATTIVO", degraded: "DEGRADATO", error: "ERRORE", unknown: "SCONOSCIUTO" },
  es: { online: "EN LÍNEA", initializing: "INICIANDO", activating: "INICIANDO", starting: "INICIANDO", turning_off: "APAGANDO", stopping: "APAGANDO", waiting: "ESPERA", retrying: "REINTENTA", idle: "EN ESPERA", standby: "EN ESPERA", cooling: "ENFRIANDO", heating: "CALENTANDO", drying: "SECANDO", dehumidifying: "SECANDO", off: "APAGADO", on: "ACTIVO", active: "ACTIVO", degraded: "DEGRADADO", error: "ERROR", unknown: "DESCONOCIDO" },
  fr: { online: "EN LIGNE", initializing: "DÉMARRAGE", activating: "DÉMARRAGE", starting: "DÉMARRAGE", turning_off: "ARRÊT", stopping: "ARRÊT", waiting: "ATTENTE", retrying: "RÉESSAIE", idle: "ATTENTE", standby: "ATTENTE", cooling: "REFROIDIT", heating: "CHAUFFE", drying: "DÉSHUMIDIFIE", dehumidifying: "DÉSHUMIDIFIE", off: "ARRÊTÉ", on: "ACTIF", active: "ACTIF", degraded: "DÉGRADÉ", error: "ERREUR", unknown: "INCONNU" },
  de: { online: "ONLINE", initializing: "STARTET", activating: "STARTET", starting: "STARTET", turning_off: "STOPPT", stopping: "STOPPT", waiting: "WARTET", retrying: "NEUSTART", idle: "BEREIT", standby: "BEREIT", cooling: "KÜHLT", heating: "HEIZT", drying: "ENTFEUCHTET", dehumidifying: "ENTFEUCHTET", off: "AUS", on: "AKTIV", active: "AKTIV", degraded: "EINGESCHRÄNKT", error: "FEHLER", unknown: "UNBEKANNT" },
  pt: { online: "ONLINE", initializing: "A INICIAR", activating: "A INICIAR", starting: "A INICIAR", turning_off: "A DESLIGAR", stopping: "A DESLIGAR", waiting: "ESPERA", retrying: "REPETE", idle: "EM ESPERA", standby: "EM ESPERA", cooling: "A ARREFECER", heating: "A AQUECER", drying: "A SECAR", dehumidifying: "A SECAR", off: "DESLIGADO", on: "ATIVO", active: "ATIVO", degraded: "DEGRADADO", error: "ERRO", unknown: "DESCONHECIDO" },
};

const QUALITY_LABELS: Record<Language, Record<string, string>> = {
  en: { confirmed: "Confirmed", estimated: "Estimated" },
  it: { confirmed: "Confermato", estimated: "Stimato" },
  es: { confirmed: "Confirmado", estimated: "Estimado" },
  fr: { confirmed: "Confirmé", estimated: "Estimé" },
  de: { confirmed: "Bestätigt", estimated: "Geschätzt" },
  pt: { confirmed: "Confirmado", estimated: "Estimado" },
};

export class ThermoMatrixCard extends LitElement {
  static properties = {
    hass: { attribute: false },
    _config: { state: true },
  };

  static styles = thermoMatrixStyles;

  public hass!: HomeAssistant;
  private _config!: ThermoMatrixConfig;
  private _labelResizeObserver?: ResizeObserver;
  private _labelSyncFrame?: number;
  private _statusDiscovery = new StatusDiscoveryCache();
  private _statusDiscoveryPromise?: Promise<void>;
  private _statusDiscoveryGeneration = 0;
  private _statusRegistryConnection?: HomeAssistant["connection"];
  private _unsubscribeStatusRegistry?: () => void;
  private _statusRegistrySubscriptionGeneration = 0;

  public static getConfigForm(): Record<string, unknown> {
    return {
      schema: [
        {
          name: "entity",
          required: true,
          selector: { entity: { domain: "climate" } },
        },
        { name: "name", selector: { text: {} } },
        {
          type: "expandable",
          name: "advanced",
          title: "Advanced",
          flatten: true,
          schema: [
            { name: "show_presets", selector: { boolean: {} } },
            { name: "show_consumption", selector: { boolean: {} } },
            {
              name: "power_entity",
              selector: { entity: { domain: "sensor" } },
            },
            { name: "status_entity", selector: { entity: {} } },
            { name: "show_climate_status", selector: { boolean: {} } },
            { name: "show_advanced_status", selector: { boolean: {} } },
            {
              name: "language",
              selector: {
                select: {
                  mode: "dropdown",
                  options: [
                    { value: "auto", label: "Automatic (Home Assistant)" },
                    { value: "en", label: "English" },
                    { value: "it", label: "Italiano" },
                    { value: "es", label: "Español" },
                    { value: "fr", label: "Français" },
                    { value: "de", label: "Deutsch" },
                    { value: "pt", label: "Português" },
                  ],
                },
              },
            },
            {
              name: "border_mode",
              selector: {
                select: {
                  mode: "dropdown",
                  options: [
                    { value: "state", label: "State color" },
                    { value: "neutral", label: "Neutral" },
                  ],
                },
              },
            },
            {
              name: "hvac_button_labels",
              selector: {
                select: {
                  mode: "dropdown",
                  options: [
                    { value: "auto", label: "Automatic" },
                    { value: "show", label: "Always show" },
                    { value: "hide", label: "Icons only" },
                  ],
                },
              },
            },
            {
              name: "preset_button_labels",
              selector: {
                select: {
                  mode: "dropdown",
                  options: [
                    { value: "auto", label: "Automatic" },
                    { value: "show", label: "Always show" },
                    { value: "hide", label: "Icons only" },
                  ],
                },
              },
            },
            {
              name: "status_display",
              selector: {
                select: {
                  mode: "dropdown",
                  options: [
                    { value: "wheel", label: "Alphabet wheel" },
                    { value: "indicators", label: "ON / IDLE / OFF indicators" },
                  ],
                },
              },
            },
            {
              name: "display_font",
              selector: {
                select: {
                  mode: "dropdown",
                  options: [
                    { value: "lcd", label: "Original LCD" },
                    { value: "condensed", label: "Condensed" },
                    { value: "mono", label: "Monospace" },
                  ],
                },
              },
            },
            {
              name: "display_size",
              selector: {
                select: {
                  mode: "dropdown",
                  options: [
                    { value: "standard", label: "Standard" },
                    { value: "large", label: "Large" },
                  ],
                },
              },
            },
            {
              name: "display_theme",
              selector: {
                select: {
                  mode: "dropdown",
                  options: [
                    { value: "state", label: "State color" },
                    { value: "classic_green", label: "Classic green LCD" },
                  ],
                },
              },
            },
            {
              name: "temperature_step",
              selector: {
                number: { min: 0.1, max: 5, step: 0.1, mode: "box" },
              },
            },
            {
              name: "tap_action",
              selector: {
                ui_action: {
                  actions: ["more-info", "none"],
                  default_action: "none",
                },
              },
              context: { entity: "entity" },
            },
          ],
        },
      ],
      computeLabel: (schema: { name?: string }) =>
        ({
          entity: "Climate entity",
          name: "Custom name",
          show_presets: "Show presets",
          show_consumption: "Show power consumption",
          power_entity: "Power sensor",
          status_entity: "Advanced status sensor",
          show_climate_status: "Show ON / IDLE / OFF status",
          show_advanced_status: "Show advanced status",
          language: "Language",
          border_mode: "Card border",
          hvac_button_labels: "HVAC button labels",
          preset_button_labels: "Preset button labels",
          status_display: "Status display",
          display_font: "Display font",
          display_size: "Display size",
          display_theme: "Display theme",
          temperature_step: "Temperature step",
          tap_action: "Display tap action",
        })[schema.name ?? ""] ?? schema.name,
      computeHelper: (schema: { name?: string }) =>
        schema.name === "power_entity"
          ? "Optional override. Without it, an autodiscovered ThermoPilot status sensor can provide power."
          : schema.name === "status_entity"
            ? "Optional override. ThermoPilot status sensors are discovered automatically on the climate device."
            : schema.name === "show_advanced_status"
              ? "Uses the manual sensor or the uniquely autodiscovered ThermoPilot status sensor."
            : undefined,
    };
  }

  public static getStubConfig(
    hass: HomeAssistant,
    entities: string[],
  ): Omit<ThermoMatrixConfig, "type"> {
    const suggested =
      entities.find((entityId) => entityId.startsWith("climate.")) ??
      Object.keys(hass.states).find((entityId) =>
        entityId.startsWith("climate."),
      ) ??
      "";

    return {
      entity: suggested,
      show_presets: true,
      show_consumption: false,
      show_climate_status: true,
      show_advanced_status: false,
      border_mode: "state",
      language: "en",
      hvac_button_labels: "hide",
      preset_button_labels: "hide",
      status_display: "indicators",
      display_font: "lcd",
      display_size: "standard",
      display_theme: "state",
      temperature_step: 0.1,
      tap_action: { action: "none" },
    };
  }

  public setConfig(config: ThermoMatrixConfig): void {
    if (!config?.entity) {
      throw new Error("ThermoMatrix Card requires a climate entity.");
    }
    if (!config.entity.startsWith("climate.")) {
      throw new Error("The configured entity must use the climate domain.");
    }

    const previousEntity = this._config?.entity;
    const previousStatusEntity = this._config?.status_entity;

    this._config = {
      ...config,
      show_presets: config.show_presets ?? true,
      show_consumption: config.show_consumption ?? false,
      show_climate_status: config.show_climate_status ?? true,
      show_advanced_status: config.show_advanced_status ?? false,
      border_mode: config.border_mode ?? "state",
      language: config.language ?? "en",
      hvac_button_labels: config.hvac_button_labels ?? "hide",
      preset_button_labels: config.preset_button_labels ?? "hide",
      status_display: config.status_display ?? "indicators",
      display_font: config.display_font ?? "lcd",
      display_size: config.display_size ?? "standard",
      display_theme: config.display_theme ?? "state",
      temperature_step: config.temperature_step ?? 0.1,
      tap_action: config.tap_action ?? { action: "none" },
    };

    if (
      previousEntity !== this._config.entity ||
      previousStatusEntity !== this._config.status_entity
    ) {
      this._invalidateStatusDiscovery();
      void this._ensureStatusDiscovery();
    }
  }

  protected firstUpdated(): void {
    this._labelResizeObserver = new ResizeObserver(() =>
      this._scheduleLabelSync(),
    );
    this._labelResizeObserver.observe(this);
    this._scheduleLabelSync();
    this._syncStatusRegistrySubscription();
    void this._ensureStatusDiscovery();
  }

  public connectedCallback(): void {
    super.connectedCallback();
    if (this.hass && this._config) {
      this._syncStatusRegistrySubscription();
      void this._ensureStatusDiscovery();
    }
  }

  protected updated(_changedProperties: PropertyValues): void {
    this._scheduleLabelSync();
    if (_changedProperties.has("hass")) {
      this._syncStatusRegistrySubscription();
      void this._ensureStatusDiscovery();
    }
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._labelResizeObserver?.disconnect();
    this._unsubscribeStatusRegistry?.();
    this._unsubscribeStatusRegistry = undefined;
    this._statusRegistryConnection = undefined;
    this._statusRegistrySubscriptionGeneration += 1;
    this._invalidateStatusDiscovery();
    if (this._labelSyncFrame !== undefined) {
      cancelAnimationFrame(this._labelSyncFrame);
    }
  }

  public getCardSize(): number {
    return 8;
  }

  protected render(): TemplateResult {
    if (!this.hass || !this._config) {
      return html`<ha-card><div class="warning">${this._t("loading")}</div></ha-card>`;
    }

    const climate = this.hass.states[this._config.entity];
    if (!climate) {
      return html`<ha-card>
        <div class="warning">
          ${this._config.entity}: ${this._t("unavailable")}
        </div>
      </ha-card>`;
    }

    const mode = climate.state;
    const dark = this.hass.themes?.darkMode === true;
    const modeColor = this._modeColor(mode, dark);
    const dynamicBorder = this._config.border_mode === "state";
    const shadow =
      dynamicBorder && mode !== "off"
        ? `0 0 18px color-mix(in srgb, ${modeColor} 58%, transparent)`
        : "0 4px 14px rgba(0,0,0,0.10)";

    return html`
      <ha-card
        class=${`${dark ? "dark " : ""}display-font-${this._config
          .display_font ?? "lcd"} display-size-${this._config
          .display_size ?? "standard"} display-theme-${this._config
          .display_theme ?? "state"}`}
        style=${`--tm-border-color:${
          dynamicBorder ? modeColor : "var(--tm-neutral-border)"
        };--tm-card-shadow:${shadow};`}
      >
        <div class="layout">
          ${this._renderModes(climate)} ${this._renderDisplay(climate)}
          ${this._renderTemperatureControls(climate)}
          ${this._renderPresets(climate)}
          <div class="brand">
            ${this._config.name ??
            (climate.attributes.friendly_name as string | undefined) ??
            "ThermoMatrix"}
          </div>
        </div>
      </ha-card>
    `;
  }

  private _renderModes(climate: HassEntity): TemplateResult {
    const modes = this._stringArray(climate.attributes.hvac_modes);
    const visibleModes = modes.length > 0 ? modes : [climate.state];
    const dark = this.hass.themes?.darkMode === true;

    return html`
      <div
        class="button-grid button-grid-modes label-${this._config
          .hvac_button_labels ?? "auto"}"
        style=${`--columns:${Math.min(visibleModes.length, 5)}`}
      >
        ${visibleModes.map((mode) => {
          const meta = MODE_META[mode] ?? {
            icon: "mdi:radiobox-blank",
            color: "#64748b",
          };
          const color = this._modeColor(mode, dark, meta.color);
          const label = this._translateValue(mode);
          return html`
            <button
              class="mode-button ${mode === "off" ? "mode-off" : ""} ${
                climate.state === mode ? "active" : ""
              }"
              style=${`--button-color:${color}`}
              title=${label}
              aria-label=${label}
              @click=${() => this._setHvacMode(mode)}
            >
              <ha-icon class="mode-icon" icon=${meta.icon}></ha-icon>
              <span class="button-label">${label}</span>
            </button>
          `;
        })}
      </div>
    `;
  }

  private _modeColor(
    mode: string,
    dark: boolean,
    fallback = "#64748b",
  ): string {
    return dark
      ? DARK_MODE_COLORS[mode] ?? MODE_META[mode]?.color ?? fallback
      : MODE_META[mode]?.color ?? fallback;
  }

  private _renderDisplay(climate: HassEntity): TemplateResult {
    const mode = climate.state;
    const action = String(climate.attributes.hvac_action ?? "");
    const status = mode === "off"
      ? "OFF"
      : action === "idle"
        ? "IDLE"
        : WORKING_ACTIONS.has(action)
          ? "ON"
          : "ON";
    const isOn = status === "ON";
    const isIdle = status === "IDLE";
    const isOff = status === "OFF";
    const statusEntityId = selectStatusEntity(
      this._config.status_entity,
      this._statusDiscovery.get(this._config.entity, this.hass.connection),
    );
    const externalStatus = statusEntityId
      ? this.hass.states[statusEntityId]
      : undefined;
    const powerEntity = this._config.power_entity
      ? this.hass.states[this._config.power_entity]
      : undefined;
    const showClimateStatus = this._config.show_climate_status ?? true;
    const showAdvancedStatus =
      (this._config.show_advanced_status ?? false) &&
      Boolean(externalStatus);
    const powerValue = selectNumericPower(
      powerEntity?.state,
      externalStatus?.attributes.power,
      Boolean(this._config.power_entity),
    );
    const powerUnit = powerEntity
      ? String(powerEntity.attributes.unit_of_measurement ?? "")
      : powerValue !== undefined
        ? "W"
        : "";
    const showPower =
      Boolean(this._config.show_consumption) && powerValue !== undefined;
    const dark = this.hass.themes?.darkMode === true;
    const classicGreen = this._config.display_theme === "classic_green";
    const backgrounds = dark
      ? {
          heat: "#E36304",
          cool: "#007AF1",
          dry: "#00A878",
          fan_only: "#00A7C4",
          auto: "#7C3AED",
          heat_cool: "#7C3AED",
          off: "#334155",
        }
      : {
          heat: "#fed7aa",
          cool: "#bfdbfe",
          dry: "#a7f3d0",
          fan_only: "#a5f3fc",
          off: "#d1d5db",
        };
    const background = classicGreen
      ? "#aebd8e"
      : backgrounds[mode as keyof typeof backgrounds] ??
        (dark ? "#334155" : "#cbd5e1");

    return html`
      <div
        class="lcd-panel ${dark ? "dark" : ""} ${classicGreen
          ? "classic-green"
          : ""} ${this._hasDisplayTapAction()
          ? "actionable"
          : ""}"
        style=${`--lcd-background:${background}`}
        role=${this._hasDisplayTapAction() ? "button" : nothing}
        tabindex=${this._hasDisplayTapAction() ? "0" : nothing}
        @click=${this._handleDisplayTap}
        @keydown=${this._handleDisplayKeydown}
      >
        <div class="lcd-values ${showClimateStatus ? "" : "external"}">
          <div class="lcd-reading current">
            <span class="lcd-reading-label">${this._t("environment")}</span>
            ${this._renderTemperature(climate.attributes.current_temperature)}
          </div>
          ${showClimateStatus
            ? this._config.status_display === "indicators"
              ? html`
                  <div class="status-stack">
                    ${this._renderStatusIndicator("ON", isOn, true)}
                    ${this._renderStatusIndicator("IDLE", isIdle, true)}
                    ${this._renderStatusIndicator("OFF", isOff, false)}
                  </div>
                `
              : html`${this._renderStatusWheel(status)}`
            : nothing}
          <div class="lcd-reading target">
            <span class="lcd-reading-label">${this._t("target")}</span>
            ${this._renderTemperature(climate.attributes.temperature)}
          </div>
        </div>
        ${this._renderSupplementalRow(
          externalStatus,
          powerValue,
          powerUnit,
          showAdvancedStatus,
          showPower,
        )}
      </div>
    `;
  }

  private _renderTemperature(value: unknown): TemplateResult {
    const numeric = Number(value);
    const formatted = Number.isFinite(numeric) ? numeric.toFixed(1) : "--";

    if (this._config.display_font !== "lcd") {
      return html`
        <span class="text-display temperature-text">
          ${formatted}<i class="text-degree">°</i>
        </span>
      `;
    }

    return html`
      <span class="lcd-display">
        ${[...formatted].map((character) =>
          character === "."
            ? html`<i class="lcd-dot"></i>`
            : this._renderDigit(character),
        )}
        <i class="lcd-degree"></i>
      </span>
    `;
  }

  private _renderDigit(value: string): TemplateResult {
    const active = SEGMENTS[value] ?? "";
    return html`
      <span class="lcd-digit">
        ${[..."abcdefg"].map(
          (segment) =>
            html`<i
              class="lcd-segment ${segment} ${active.includes(segment)
                ? "on"
                : ""}"
            ></i>`,
        )}
      </span>
    `;
  }

  private _renderStatusWheel(status: string): TemplateResult {
    const padded = status === "IDLE"
      ? status
      : status === "OFF"
        ? " OFF"
        : "  ON";

    return html`
      <div class="status-wheel" role="status" aria-label=${status}>
        ${[...padded].map((character, index) =>
          keyed(
            `${status}-${index}`,
            this._renderWheelReel(character, index),
          ),
        )}
      </div>
    `;
  }

  private _renderStatusIndicator(
    label: string,
    active: boolean,
    blink: boolean,
  ): TemplateResult {
    return html`
      <span class="status-box ${active ? "active" : ""} ${active && blink
        ? "blink"
        : ""}">
        <span class="status-text">${label}</span>
      </span>
    `;
  }

  private _renderWheelReel(character: string, index: number): TemplateResult {
    const wheelIndex = Math.max(0, WHEEL_CHARACTERS.indexOf(character));
    return html`
      <span class="wheel-window" aria-hidden="true">
        <span
          class="wheel-strip"
          style=${`--wheel-offset:${6 - wheelIndex * 14}px;--wheel-delay:${
            index * 55
          }ms`}
        >
          ${WHEEL_CHARACTERS.map(
            (wheelCharacter) =>
              html`<i class=${wheelCharacter === character ? "selected" : ""}>
                ${this._renderMatrixChar(wheelCharacter)}
              </i>`,
          )}
        </span>
      </span>
    `;
  }

  private _renderExternalStatus(value: string): unknown {
    return keyed(
      value,
      html`<span class="external-status-slide">${value}</span>`,
    );
  }

  private _renderMatrixChar(value: string): TemplateResult {
    const pattern = (LETTERS[value] ?? Array(7).fill("00000")).join("");
    return html`
      <span class="matrix-char">
        ${[...pattern].map(
          (pixel) =>
            html`<i class="matrix-pixel ${pixel === "1" ? "on" : ""}"></i>`,
        )}
      </span>
    `;
  }

  private _renderTemperatureControls(climate: HassEntity): TemplateResult {
    return html`
      <div class="temperature-controls">
        <button title="Diminuisci temperatura" @click=${() => this._step(climate, -1)}>
          −
        </button>
        <button title="Aumenta temperatura" @click=${() => this._step(climate, 1)}>
          +
        </button>
      </div>
    `;
  }

  private _renderPresets(climate: HassEntity): TemplateResult | typeof nothing {
    if (!this._config.show_presets) {
      return nothing;
    }

    const presets = this._stringArray(climate.attributes.preset_modes);
    if (presets.length === 0) {
      return nothing;
    }

    const activePreset = String(climate.attributes.preset_mode ?? "");
    const dark = this.hass.themes?.darkMode === true;
    const activePresetColor = this._modeColor(climate.state, dark);
    return html`
      <div
        class="button-grid button-grid-presets label-${this._config
          .preset_button_labels ?? "auto"}"
        style=${`--columns:${Math.min(
          presets.length,
          5,
        )};--active-preset-color:${activePresetColor}`}
      >
        ${presets.map((preset) => {
          const meta = PRESET_META[preset] ?? {
            icon: "mdi:bookmark-outline",
            color: "#64748b",
          };
          const color = dark
            ? DARK_PRESET_COLORS[preset] ?? meta.color
            : meta.color;
          const label = this._translateValue(preset);
          return html`
            <button
              class=${activePreset === preset ? "active" : ""}
              style=${`--button-color:${color}`}
              title=${label}
              aria-label=${label}
              @click=${() => this._setPreset(preset)}
            >
              <ha-icon class="preset-icon" icon=${meta.icon}></ha-icon>
              <span class="button-label">${label}</span>
            </button>
          `;
        })}
      </div>
    `;
  }

  private _renderSupplementalRow(
    externalStatus: HassEntity | undefined,
    powerValue: number | undefined,
    powerUnit: string,
    showAdvancedStatus: boolean,
    showPower: boolean,
  ): TemplateResult | typeof nothing {
    if (!showAdvancedStatus && !showPower) {
      return nothing;
    }

    const advancedStatus = externalStatus
      ? this._translateAdvancedStatus(externalStatus.state)
      : this._t("unavailable").toUpperCase();
    const rawStateQuality = String(externalStatus?.attributes.state_quality ?? "");
    const stateQuality = rawStateQuality === "confirmed" || rawStateQuality === "estimated"
      ? rawStateQuality
      : "";
    const qualityLabel = QUALITY_LABELS[this._language()][stateQuality];
    const statusTitle = qualityLabel
      ? `${advancedStatus} · ${qualityLabel}`
      : advancedStatus;

    return html`
      <div class="lcd-supplemental ${showAdvancedStatus ? "" : "power-only"}">
        ${showAdvancedStatus
          ? html`
              <div class="lcd-advanced-status">
                <span class="lcd-supplemental-label">
                  ${STATUS_LABELS[this._language()]}
                </span>
                <span
                  class="lcd-advanced-value quality-${stateQuality || "unknown"}"
                  title=${statusTitle}
                  aria-label=${statusTitle}
                >
                  ${this._renderExternalStatus(advancedStatus)}
                </span>
              </div>
            `
          : nothing}
        ${showPower
          ? html`
              <div class="lcd-power">
                <span class="lcd-supplemental-label">
                  ${this._t("consumption")}
                </span>
                <span class="lcd-power-value">
                  ${this._renderLcdNumber(powerValue)}
                  <span class="lcd-consumption-unit">${powerUnit}</span>
                </span>
              </div>
            `
          : nothing}
      </div>
    `;
  }

  private _renderLcdNumber(value: unknown): TemplateResult {
    const numeric = Number(value);
    const formatted = Number.isFinite(numeric)
      ? String(Math.round(numeric * 10) / 10)
      : "--";

    if (this._config.display_font !== "lcd") {
      return html`<span class="text-display power-text">${formatted}</span>`;
    }

    return html`
      <span class="lcd-display lcd-number">
        ${[...formatted].map((character) =>
          character === "."
            ? html`<i class="lcd-dot"></i>`
            : this._renderDigit(character),
        )}
      </span>
    `;
  }

  private _renderMatrixWord(value: string): TemplateResult {
    return html`
      <span class="matrix-word">
        ${[...value].map((character) =>
          character === " "
            ? html`<span class="matrix-space"></span>`
            : this._renderMatrixChar(character),
        )}
      </span>
    `;
  }

  private async _setHvacMode(hvacMode: string): Promise<void> {
    await this.hass.callService("climate", "set_hvac_mode", {
      entity_id: this._config.entity,
      hvac_mode: hvacMode,
    });
  }

  private _invalidateStatusDiscovery(): void {
    this._statusDiscoveryGeneration += 1;
    this._statusDiscovery.invalidate();
  }

  private async _ensureStatusDiscovery(): Promise<void> {
    if (
      !this.hass ||
      !this._config ||
      this._config.status_entity ||
      this._statusDiscoveryPromise ||
      this._statusDiscovery.get(this._config.entity, this.hass.connection) !== undefined
    ) {
      return;
    }

    const climateEntity = this._config.entity;
    const connection = this.hass.connection;
    const generation = this._statusDiscoveryGeneration;
    const request = this.hass.callWS<EntityRegistryEntry[]>({
      type: "config/entity_registry/list",
    });

    this._statusDiscoveryPromise = request
      .then((registry) => {
        if (
          generation !== this._statusDiscoveryGeneration ||
          climateEntity !== this._config.entity ||
          connection !== this.hass.connection
        ) {
          return;
        }
        this._statusDiscovery.set(
          climateEntity,
          connection,
          discoverThermoPilotStatusEntity(climateEntity, registry, this.hass.states),
        );
        this.requestUpdate();
      })
      .catch(() => {
        if (generation === this._statusDiscoveryGeneration) {
          this._statusDiscovery.set(climateEntity, connection, null);
        }
      })
      .finally(() => {
        this._statusDiscoveryPromise = undefined;
        void this._ensureStatusDiscovery();
      });

    await this._statusDiscoveryPromise;
  }

  private _syncStatusRegistrySubscription(): void {
    const connection = this.hass?.connection;
    if (connection === this._statusRegistryConnection) {
      return;
    }

    this._unsubscribeStatusRegistry?.();
    this._unsubscribeStatusRegistry = undefined;
    this._statusRegistryConnection = connection;
    this._invalidateStatusDiscovery();
    const subscriptionGeneration = ++this._statusRegistrySubscriptionGeneration;

    if (!connection?.subscribeEvents) {
      return;
    }

    void connection.subscribeEvents(
      () => {
        this._invalidateStatusDiscovery();
        void this._ensureStatusDiscovery();
      },
      "entity_registry_updated",
    ).then((unsubscribe) => {
      if (subscriptionGeneration === this._statusRegistrySubscriptionGeneration) {
        this._unsubscribeStatusRegistry = unsubscribe;
      } else {
        unsubscribe();
      }
    }).catch(() => undefined);
  }

  private _hasDisplayTapAction(): boolean {
    return this._config.tap_action?.action === "more-info";
  }

  private _handleDisplayTap(): void {
    if (!this._hasDisplayTapAction()) {
      return;
    }

    this.dispatchEvent(new CustomEvent("hass-more-info", {
      bubbles: true,
      composed: true,
      detail: { entityId: this._config.entity },
    }));
  }

  private _handleDisplayKeydown(event: KeyboardEvent): void {
    if (event.key !== "Enter" && event.key !== " ") {
      return;
    }
    event.preventDefault();
    this._handleDisplayTap();
  }

  private async _setPreset(presetMode: string): Promise<void> {
    await this.hass.callService("climate", "set_preset_mode", {
      entity_id: this._config.entity,
      preset_mode: presetMode,
    });
  }

  private async _step(climate: HassEntity, direction: -1 | 1): Promise<void> {
    const target = Number(climate.attributes.temperature);
    if (!Number.isFinite(target)) {
      return;
    }

    const configuredStep = Number(this._config.temperature_step);
    const entityStep = Number(climate.attributes.target_temp_step);
    const step = Number.isFinite(configuredStep)
      ? configuredStep
      : Number.isFinite(entityStep)
        ? entityStep
        : 0.5;
    const temperature = Math.round((target + direction * step) * 10) / 10;

    await this.hass.callService("climate", "set_temperature", {
      entity_id: this._config.entity,
      temperature,
    });
  }

  private _stringArray(value: unknown): string[] {
    return Array.isArray(value)
      ? value.filter((item): item is string => typeof item === "string")
      : [];
  }

  private _humanize(value: string): string {
    return value
      .replaceAll("_", " ")
      .replace(/\b\w/g, (character) => character.toUpperCase());
  }

  private _language(): Language {
    const configured = this._config.language ?? "auto";
    const requested =
      configured === "auto"
        ? String(this.hass.locale?.language ?? "en").toLowerCase().split("-")[0]
        : configured;
    return requested in TRANSLATIONS ? (requested as Language) : "en";
  }

  private _t(key: TranslationKey): string {
    return TRANSLATIONS[this._language()][key] ?? TRANSLATIONS.en[key];
  }

  private _translateValue(value: string): string {
    return value in TRANSLATIONS.en
      ? this._t(value as TranslationKey)
      : this._humanize(value);
  }

  private _translateAdvancedStatus(value: string): string {
    const normalized = value.trim().toLowerCase().replaceAll(" ", "_");
    const language = this._language();
    return STATUS_TRANSLATIONS[language][normalized] ??
      STATUS_TRANSLATIONS.en[normalized] ??
      this._humanize(value).toUpperCase();
  }

  private _scheduleLabelSync(): void {
    if (this._labelSyncFrame !== undefined) {
      cancelAnimationFrame(this._labelSyncFrame);
    }
    this._labelSyncFrame = requestAnimationFrame(() => {
      this._labelSyncFrame = undefined;
      this._syncAutoLabels();
    });
  }

  private _syncAutoLabels(): void {
    this.renderRoot
      .querySelectorAll<HTMLElement>(".button-grid.label-auto")
      .forEach((grid) => {
        const buttons = [...grid.querySelectorAll<HTMLButtonElement>("button")];
        const compact = buttons.some((button) => {
          const label = button.querySelector<HTMLElement>(".button-label");
          if (!label) {
            return false;
          }
          const availableWidth = button.getBoundingClientRect().width - 20;
          return label.scrollWidth > availableWidth;
        });
        grid.classList.toggle("labels-compact", compact);
      });
  }
}

if (!customElements.get("thermomatrix-card")) {
  customElements.define("thermomatrix-card", ThermoMatrixCard);
}

window.customCards = window.customCards ?? [];
window.customCards.push({
  type: "thermomatrix-card",
  name: "ThermoMatrix Card",
  description: "Termostato LCD modulare per entità climate",
  preview: true,
  getEntitySuggestion: (_hass: HomeAssistant, entityId: string) =>
    getThermoMatrixEntitySuggestion(entityId),
});

console.info(
  `%c THERMOMATRIX-CARD %c v${VERSION} `,
  "color:white;background:#172554;font-weight:700",
  "color:#172554;background:#bfdbfe",
);
