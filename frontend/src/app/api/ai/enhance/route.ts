import { readLimitedJson, BodyTooLargeError } from "@/lib/request-limits";
import { z } from "zod";
import { NextRequest, NextResponse } from "next/server";
import { callAI } from "@/lib/ai/providers";
import { apiError } from "@/lib/api-utils";

export async function POST(request: NextRequest) {
  try {
    const result = z.object({ sectionType: z.string().max(100), content: z.union([z.string().max(10000), z.object({ headline: z.string().max(500).optional(), skills: z.array(z.string().max(200)).max(100).optional() })]) }).safeParse(await readLimitedJson(request));
    if (!result.success) return NextResponse.json({ error: "Invalid enhancement input" }, { status: 400 });
    const { sectionType, content } = result.data;
    if ((sectionType === "summary") !== (typeof content === "object")) return NextResponse.json({ error: "Invalid section content" }, { status: 400 });

    let aiPrompt = "";
    if (sectionType === "summary" && typeof content === "object") {
      aiPrompt = `
You are an expert resume writer specializing in semiconductor and electronics engineering.
Create a compelling, professional 3-4 sentence resume summary/bio for an engineer based on:
Headline: ${content.headline || ""}
Skills: ${(content.skills || []).join(", ")}

Focus on technical keywords, research potential, and core VLSI/RTL/electronics competencies. Do not include boilerplate introductory text, greetings, or explanations. Just output the finished summary bio text directly.
`;
    } else if (sectionType.startsWith("experience_") || sectionType.startsWith("project_")) {
      aiPrompt = `
You are an expert technical editor. Rewrite the following resume work experience or project description to make it look professional, clean, action-oriented, and optimized for Applicant Tracking Systems (ATS) in the VLSI/hardware/semiconductor space:
"""
${content}
"""

Instructions:
1. Use strong action verbs (e.g. designed, verified, simulated, synthesized, verified, analyzed).
2. Highlight methodologies, tools used (e.g. Verilog, SystemVerilog, UVM, Cadence, Synopsys, Vivado), and metrics where possible.
3. Organize as clean, concise professional bullet points or a short paragraph.
4. Never invent metrics, qualifications or tools not present in the input.
5. Output ONLY the optimized description. No comments, no markdown codeblocks, no intro text.
`;
    } else {
      return NextResponse.json({ error: "Invalid section type" }, { status: 400 });
    }

    const aiRes = await callAI(aiPrompt, undefined, { feature: "resume_enhance" });
    const enhancedText = aiRes.text.trim();

    return NextResponse.json({ success: true, enhancedText });
  } catch (err: any) {
    if (err instanceof BodyTooLargeError) return NextResponse.json({ error: "Request too large" }, { status: 413 });
    if (err instanceof SyntaxError) return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    return apiError(err, "ai-enhance");
  }
}
