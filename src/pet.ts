import { readFileSync, writeFileSync, existsSync } from "fs";
import { dirname, resolve } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_PATH = resolve(__dirname, "..", "data", "pet.json");

// ── Types ──────────────────────────────────────────────────────────────────

export type Species = "cat" | "dog" | "rabbit" | "dragon" | "alien";
export type Mood = "happy" | "neutral" | "sad" | "critical";
export type Food = "fish" | "meat" | "salad" | "candy" | "premium_food";
export type Activity = "ball" | "laser" | "puzzle" | "walk";

export interface Animation {
  type: string | null;
  detail: string | null;
  started_at: string | null;
}

export interface ActionLogEntry {
  action: string;
  detail: string;
  timestamp: string;
}

export interface PetState {
  name: string;
  species: Species;
  hunger: number;
  happiness: number;
  energy: number;
  health: number;
  is_alive: boolean;
  born_at: string;
  last_updated: string;
  action_log: ActionLogEntry[];
  current_animation: Animation;
}

// ── Defaults ───────────────────────────────────────────────────────────────

const DEFAULT_PET: PetState = {
  name: "Tama",
  species: "cat",
  hunger: 80,
  happiness: 80,
  energy: 80,
  health: 80,
  is_alive: true,
  born_at: new Date().toISOString(),
  last_updated: new Date().toISOString(),
  action_log: [],
  current_animation: { type: null, detail: null, started_at: null },
};

// ── Helpers ────────────────────────────────────────────────────────────────

function clamp(v: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, v));
}

export function getMood(pet: PetState): Mood {
  const avg = (pet.hunger + pet.happiness + pet.energy + pet.health) / 4;
  if (avg > 70) return "happy";
  if (avg > 40) return "neutral";
  if (avg > 20) return "sad";
  return "critical";
}

function getAge(pet: PetState): string {
  const ms = Date.now() - new Date(pet.born_at).getTime();
  const mins = Math.floor(ms / 60_000);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ${mins % 60}m`;
  const days = Math.floor(hrs / 24);
  return `${days}d ${hrs % 24}h`;
}

function setAnimation(pet: PetState, type: string, detail: string): void {
  pet.current_animation = {
    type,
    detail,
    started_at: new Date().toISOString(),
  };
}

function logAction(pet: PetState, action: string, detail: string): void {
  pet.action_log.push({
    action,
    detail,
    timestamp: new Date().toISOString(),
  });
  // Keep only the last 20 entries
  if (pet.action_log.length > 20) {
    pet.action_log = pet.action_log.slice(-20);
  }
}

// ── Persistence ────────────────────────────────────────────────────────────

export function loadPet(): PetState {
  if (!existsSync(DATA_PATH)) {
    const fresh = { ...DEFAULT_PET, born_at: new Date().toISOString(), last_updated: new Date().toISOString() };
    writeFileSync(DATA_PATH, JSON.stringify(fresh, null, 2));
    return fresh;
  }
  return JSON.parse(readFileSync(DATA_PATH, "utf-8"));
}

export function savePet(pet: PetState): void {
  pet.last_updated = new Date().toISOString();
  writeFileSync(DATA_PATH, JSON.stringify(pet, null, 2));
}

// ── Decay ──────────────────────────────────────────────────────────────────

export function applyDecay(pet: PetState): void {
  if (!pet.is_alive) return;

  const now = Date.now();
  const last = new Date(pet.last_updated).getTime();
  const elapsedMin = (now - last) / 60_000;

  if (elapsedMin < 0.1) return; // skip trivial intervals

  // hunger: -1 every 2 minutes
  pet.hunger = clamp(pet.hunger - elapsedMin / 2);
  // happiness: -1 every 3 minutes
  pet.happiness = clamp(pet.happiness - elapsedMin / 3);
  // energy: -1 every 4 minutes
  pet.energy = clamp(pet.energy - elapsedMin / 4);
  // health: -1 every 5 min IF hunger < 20
  if (pet.hunger < 20) {
    pet.health = clamp(pet.health - elapsedMin / 5);
  }

  // Death check
  if (pet.hunger <= 0 || pet.health <= 0) {
    pet.is_alive = false;
    pet.hunger = clamp(pet.hunger);
    pet.health = clamp(pet.health);
    setAnimation(pet, "death", "skull");
    logAction(pet, "death", pet.hunger <= 0 ? "starved" : "health depleted");
  }
}

// ── Dead guard ─────────────────────────────────────────────────────────────

export function deadGuard(pet: PetState): string | null {
  if (!pet.is_alive) {
    return `${pet.name} is dead. Use revive_pet to bring them back.`;
  }
  return null;
}

// ── Actions ────────────────────────────────────────────────────────────────

const FOOD_EFFECTS: Record<Food, { hunger: number; happiness: number; health: number }> = {
  fish:         { hunger: 25, happiness: 5,  health: 5 },
  meat:         { hunger: 30, happiness: 10, health: 0 },
  salad:        { hunger: 15, happiness: 0,  health: 10 },
  candy:        { hunger: 10, happiness: 20, health: -5 },
  premium_food: { hunger: 35, happiness: 15, health: 10 },
};

export function feedPet(pet: PetState, food: Food): string {
  const fx = FOOD_EFFECTS[food];
  if (!fx) return `Unknown food: ${food}`;

  pet.hunger = clamp(pet.hunger + fx.hunger);
  pet.happiness = clamp(pet.happiness + fx.happiness);
  pet.health = clamp(pet.health + fx.health);

  setAnimation(pet, "feed", food);
  logAction(pet, "feed", food);
  return `Fed ${pet.name} with ${food}. Hunger: ${Math.round(pet.hunger)}, Happiness: ${Math.round(pet.happiness)}, Health: ${Math.round(pet.health)}.`;
}

const ACTIVITY_EFFECTS: Record<Activity, { happiness: number; energy: number; hunger: number }> = {
  ball:   { happiness: 20, energy: -15, hunger: -10 },
  laser:  { happiness: 25, energy: -10, hunger: -5 },
  puzzle: { happiness: 15, energy: -5,  hunger: -3 },
  walk:   { happiness: 15, energy: -20, hunger: -15 },
};

export function playWithPet(pet: PetState, activity: Activity): string {
  const fx = ACTIVITY_EFFECTS[activity];
  if (!fx) return `Unknown activity: ${activity}`;

  pet.happiness = clamp(pet.happiness + fx.happiness);
  pet.energy = clamp(pet.energy + fx.energy);
  pet.hunger = clamp(pet.hunger + fx.hunger);

  setAnimation(pet, "play", activity);
  logAction(pet, "play", activity);
  return `Played ${activity} with ${pet.name}. Happiness: ${Math.round(pet.happiness)}, Energy: ${Math.round(pet.energy)}.`;
}

export function putToSleep(pet: PetState): string {
  if (pet.energy >= 60) {
    return `${pet.name} is not tired enough to sleep (energy: ${Math.round(pet.energy)}, needs < 60).`;
  }
  pet.energy = clamp(pet.energy + 40);
  setAnimation(pet, "sleep", "zzz");
  logAction(pet, "sleep", `energy restored to ${Math.round(pet.energy)}`);
  return `${pet.name} took a nap. Energy: ${Math.round(pet.energy)}.`;
}

export function healPet(pet: PetState): string {
  if (pet.health >= 70) {
    return `${pet.name} is healthy enough (health: ${Math.round(pet.health)}, needs < 70).`;
  }
  pet.health = clamp(pet.health + 30);
  setAnimation(pet, "heal", "sparkle");
  logAction(pet, "heal", `health restored to ${Math.round(pet.health)}`);
  return `Healed ${pet.name}. Health: ${Math.round(pet.health)}.`;
}

export function renamePet(pet: PetState, newName: string): string {
  if (newName.length < 1 || newName.length > 30) {
    return "Name must be between 1 and 30 characters.";
  }
  const old = pet.name;
  pet.name = newName;
  setAnimation(pet, "rename", newName);
  logAction(pet, "rename", `${old} -> ${newName}`);
  return `Renamed ${old} to ${newName}.`;
}

export function changeSpecies(pet: PetState, species: Species): string {
  const valid: Species[] = ["cat", "dog", "rabbit", "dragon", "alien"];
  if (!valid.includes(species)) {
    return `Invalid species. Choose from: ${valid.join(", ")}.`;
  }
  pet.species = species;
  pet.hunger = 70;
  pet.happiness = 70;
  pet.energy = 70;
  pet.health = 70;
  setAnimation(pet, "transform", species);
  logAction(pet, "change_species", species);
  return `${pet.name} transformed into a ${species}! All stats reset to 70.`;
}

export function revivePet(pet: PetState): string {
  if (pet.is_alive) {
    return `${pet.name} is already alive!`;
  }
  pet.is_alive = true;
  pet.hunger = 50;
  pet.happiness = 50;
  pet.energy = 50;
  pet.health = 50;
  setAnimation(pet, "revive", "phoenix");
  logAction(pet, "revive", "resurrected");
  return `${pet.name} has been revived! All stats set to 50.`;
}

export function checkStatus(pet: PetState): object {
  return {
    name: pet.name,
    species: pet.species,
    is_alive: pet.is_alive,
    age: getAge(pet),
    stats: {
      hunger: Math.round(pet.hunger),
      happiness: Math.round(pet.happiness),
      energy: Math.round(pet.energy),
      health: Math.round(pet.health),
    },
    mood: getMood(pet),
    recent_actions: pet.action_log.slice(-5),
    current_animation: pet.current_animation,
  };
}
