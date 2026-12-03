"use server";
import { makeActions } from "../../../lib/opportunities/actions";

const actions = makeActions("internships");

export async function createInternshipDraft() { return actions.createDraft(); }
export async function saveInternship(args) { return actions.save(args); }
export async function setInternshipStatus(args) { return actions.setStatus(args); }
export async function publishInternshipMany(args) { return actions.publishMany(args); }
export async function removeInternship(id) { return actions.remove(id); }
