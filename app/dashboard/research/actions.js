"use server";
import { makeActions } from "../../../lib/opportunities/actions";

const actions = makeActions("research");

export async function createResearchDraft() { return actions.createDraft(); }
export async function saveResearch(args) { return actions.save(args); }
export async function setResearchStatus(args) { return actions.setStatus(args); }
export async function publishResearchMany(args) { return actions.publishMany(args); }
export async function removeResearch(id) { return actions.remove(id); }
