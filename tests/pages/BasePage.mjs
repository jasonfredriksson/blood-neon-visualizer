import { BasePage as PshBasePage } from "playwright-self-healing";

/**
 * Shared base for Blood page objects. Extends the PSH BasePage, which exposes
 * this.healablePage for interactions and this.page for read-only assertions.
 */
export class BasePage extends PshBasePage {}
