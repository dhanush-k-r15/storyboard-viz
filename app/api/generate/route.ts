import { NextResponse } from "next/server";

// NEW: Force Vercel to use the Edge Runtime (25-second timeout) instead of Node.js (10-second timeout)
export const runtime = "edge";

export async function POST(request: Request) {
  try {
    const { prompt, seed } = await request.json();

    const triggerPhrase = "A rough grayscale storyboard sketch of ";
    const styleSuffix = ", masterpiece, high contrast, clean lines, heavy ink, deep blacks, aggressive cross-hatching, comic book draft style, similar to Absolute Batman visual aesthetic, monochrome, hand-drawn";

    const engineeredPrompt = `${triggerPhrase}${prompt}${styleSuffix}`;

    const response = await fetch(
      "https://router.huggingface.co/hf-inference/models/stabilityai/stable-diffusion-xl-base-1.0",
      {
        headers: {
          Authorization: `Bearer ${process.env.HF_TOKEN}`,
          "Content-Type": "application/json",
        },
        method: "POST",
        body: JSON.stringify({ 
          inputs: engineeredPrompt,
          parameters: {
            seed: seed || Math.floor(Math.random() * 1000000)
          }
        }),
      }
    );

    if (!response.ok) {
      throw new Error(`Hugging Face API error: ${response.status} ${response.statusText}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    
    // NEW: Edge-compatible Base64 conversion (Replacing Node's Buffer)
    const bytes = new Uint8Array(arrayBuffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    const base64String = btoa(binary);
    const base64Image = `data:image/jpeg;base64,${base64String}`;

    return NextResponse.json({ imageUrl: base64Image });

  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: "Failed to generate image" },
      { status: 500 }
    );
  }
}