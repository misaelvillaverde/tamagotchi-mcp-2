import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import {
  loadPet, savePet, applyDecay, deadGuard,
  feedPet, playWithPet, putToSleep, healPet,
  renamePet, changeSpecies, revivePet, checkStatus,
  type Food, type Activity, type Species,
} from "./pet.js";

const server = new McpServer({
  name: "tamagotchi",
  version: "1.0.0",
});

// Helper: run the standard pipeline (load -> decay -> guard -> action -> save)
function pipeline<T>(
  action: (pet: ReturnType<typeof loadPet>) => T,
  { skipDeadGuard = false } = {}
): T | string {
  const pet = loadPet();
  applyDecay(pet);

  if (!skipDeadGuard) {
    const err = deadGuard(pet);
    if (err) {
      savePet(pet); // persist decay even on error
      return err;
    }
  }

  const result = action(pet);
  savePet(pet);
  return result;
}

// ── Tools ──────────────────────────────────────────────────────────────────

server.tool(
  "check_status",
  "Get the pet's full status: stats, mood, age, and recent actions.",
  {},
  async () => {
    const result = pipeline((pet) => checkStatus(pet), { skipDeadGuard: true });
    return {
      content: [{ type: "text", text: typeof result === "string" ? result : JSON.stringify(result, null, 2) }],
    };
  }
);

server.tool(
  "feed_pet",
  "Feed the pet. Options: fish, meat, salad, candy, premium_food.",
  { food: z.enum(["fish", "meat", "salad", "candy", "premium_food"]).describe("Type of food to give") },
  async ({ food }) => {
    const result = pipeline((pet) => feedPet(pet, food as Food));
    return { content: [{ type: "text", text: result as string }] };
  }
);

server.tool(
  "play_with_pet",
  "Play with the pet. Options: ball, laser, puzzle, walk.",
  { activity: z.enum(["ball", "laser", "puzzle", "walk"]).describe("Activity to play") },
  async ({ activity }) => {
    const result = pipeline((pet) => playWithPet(pet, activity as Activity));
    return { content: [{ type: "text", text: result as string }] };
  }
);

server.tool(
  "put_to_sleep",
  "Put the pet to sleep. Restores +40 energy. Requires energy < 60.",
  {},
  async () => {
    const result = pipeline((pet) => putToSleep(pet));
    return { content: [{ type: "text", text: result as string }] };
  }
);

server.tool(
  "heal_pet",
  "Heal the pet. Restores +30 health. Requires health < 70.",
  {},
  async () => {
    const result = pipeline((pet) => healPet(pet));
    return { content: [{ type: "text", text: result as string }] };
  }
);

server.tool(
  "rename_pet",
  "Rename the pet. Name must be 1-30 characters.",
  { new_name: z.string().min(1).max(30).describe("New name for the pet") },
  async ({ new_name }) => {
    const result = pipeline((pet) => renamePet(pet, new_name));
    return { content: [{ type: "text", text: result as string }] };
  }
);

server.tool(
  "change_species",
  "Change the pet's species. Resets all stats to 70. Options: cat, dog, rabbit, dragon, alien.",
  { species: z.enum(["cat", "dog", "rabbit", "dragon", "alien"]).describe("New species") },
  async ({ species }) => {
    const result = pipeline((pet) => changeSpecies(pet, species as Species));
    return { content: [{ type: "text", text: result as string }] };
  }
);

server.tool(
  "revive_pet",
  "Revive a dead pet. All stats reset to 50.",
  {},
  async () => {
    const result = pipeline((pet) => revivePet(pet), { skipDeadGuard: true });
    return { content: [{ type: "text", text: result as string }] };
  }
);

// ── Start ──────────────────────────────────────────────────────────────────

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
