import { test as pshTest, expect } from "playwright-self-healing";

// Shared fixtures: specs import test and expect from here, and receive a HealablePage.
export const test = pshTest;
export { expect };
