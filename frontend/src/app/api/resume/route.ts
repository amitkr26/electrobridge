import { readLimitedJson, BodyTooLargeError } from "@/lib/request-limits";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

export const dynamic = "force-dynamic";

const resumeSchema = z.object({
  full_name: z.string().max(10000).optional().default(""),
  email: z.string().max(254).email().optional().or(z.literal("")),
  phone: z.string().max(10000).optional().default(""),
  location: z.string().max(10000).optional().default(""),
  linkedin: z.string().max(10000).optional().default(""),
  github: z.string().max(10000).optional().default(""),
  website: z.string().max(10000).optional().default(""),
  headline: z.string().max(10000).optional().default(""),
  summary: z.string().max(10000).optional().default(""),
  skills: z.array(z.string().trim().min(1).max(200)).max(200).optional().default([]),
  education: z.array(z.record(z.string(), z.unknown())).max(100).optional().default([]),
  experience: z.array(z.record(z.string(), z.unknown())).max(100).optional().default([]),
  projects: z.array(z.record(z.string(), z.unknown())).max(100).optional().default([]),
  certifications: z.array(z.record(z.string(), z.unknown())).max(100).optional().default([]),
  publications: z.array(z.record(z.string(), z.unknown())).max(100).optional().default([]),
  awards: z.array(z.record(z.string(), z.unknown())).max(100).optional().default([]),
}).passthrough();

function calculateAtsScore(resume: z.infer<typeof resumeSchema>) {
  let score = 0;
  const feedback: string[] = [];

  if (resume.full_name && resume.full_name.length > 2) score += 5;
  if (resume.email && resume.email.includes("@")) score += 5;
  if (resume.phone && resume.phone.length >= 8) score += 5;
  if (resume.headline && resume.headline.length > 5) score += 5;
  if (resume.summary && resume.summary.length > 20) score += 5;

  const skillsCount = Array.isArray(resume.skills) ? resume.skills.length : 0;
  if (skillsCount >= 5) score += 10;
  else feedback.push("Add at least 5 key technical semiconductor skills (e.g. Verilog, UVM, STA).");

  const expCount = Array.isArray(resume.experience) ? resume.experience.length : 0;
  if (expCount >= 1) score += 10;
  else feedback.push("Add detailed internship, research lab, or industry experience.");

  const eduCount = Array.isArray(resume.education) ? resume.education.length : 0;
  if (eduCount >= 1) score += 10;
  else feedback.push("Add your academic background (Degree, University, Graduation Year).");

  const projCount = Array.isArray(resume.projects) ? resume.projects.length : 0;
  if (projCount >= 1) score += 5;

  return {
    score: Math.min(100, Math.max(0, Math.round(score * 100 / 60))),
    feedback: feedback.length > 0 ? feedback : ["Great profile! Resume completeness checks passed. Job-specific ATS compatibility is not assessed."],
  };
}

export async function GET(request: NextRequest) {
  // Without auth, return empty resume data (guest mode — client uses localStorage)
  return NextResponse.json({
    resume: {},
    versions: [],
    ats_score: 0,
    ats_feedback: ["Guest mode — sign in to save resumes to the cloud."],
  });
}

export async function POST(request: NextRequest) {
  return PATCH(request);
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await readLimitedJson(request);
    const updates = resumeSchema.parse(body);
    const { score, feedback } = calculateAtsScore(updates);

    // Without auth, just return success with ATS score (data lives in localStorage)
    return NextResponse.json({
      success: true,
      resume: updates,
      version: null,
      ats_score: score,
      ats_feedback: feedback,
    });
  } catch (err: unknown) {
    if (err instanceof BodyTooLargeError) return NextResponse.json({ error: "Request too large" }, { status: 413 });
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid resume data" }, { status: 400 });
    }
    if (err instanceof SyntaxError) {
      return NextResponse.json({ error: "Invalid JSON in request body" }, { status: 400 });
    }
    return NextResponse.json({ error: "Failed to process resume" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  // Without auth, just return success (no server data to delete)
  return NextResponse.json({ success: true });
}
