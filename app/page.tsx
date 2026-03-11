"use client";

import { useState, useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { jsPDF } from "jspdf";

gsap.registerPlugin(useGSAP);

export default function Storyboard() {
  const [prompts, setPrompts] = useState<string[]>(["", "", "", ""]);
  const [images, setImages] = useState<(string | null)[]>([null, null, null, null]);
  const [loading, setLoading] = useState(false);
  const [regeneratingIndex, setRegeneratingIndex] = useState<number | null>(null);
  const [referenceImage, setReferenceImage] = useState<string | null>(null);
  
  // State for the editable document header
  const [docTitle, setDocTitle] = useState("STORYBOARD");
  const [docSubtitle, setDocSubtitle] = useState("ACTION SEQUENCE DRAFT");
  const [docDate, setDocDate] = useState(new Date().toLocaleDateString());
  
  // State for the 3D Hero Parallax effect
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const pageContainer = useRef<HTMLDivElement>(null);

  const handleMouseMove = (e: React.MouseEvent) => {
    const x = (e.clientX / window.innerWidth) * 2 - 1;
    const y = (e.clientY / window.innerHeight) * 2 - 1;
    setMousePos({ x, y });
  };

  const handlePromptChange = (index: number, value: string) => {
    const newPrompts = [...prompts];
    newPrompts[index] = value;
    setPrompts(newPrompts);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setReferenceImage(reader.result as string);
        const newImages = [...images];
        newImages[0] = reader.result as string;
        setImages(newImages);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleGenerateAll = async () => {
    setLoading(true);
    setImages(referenceImage ? [referenceImage, null, null, null] : [null, null, null, null]); 
    const lockedSeed = Math.floor(Math.random() * 1000000);

    try {
      const fetchPromises = prompts.map(async (prompt, index) => {
        if (!prompt.trim() || (index === 0 && referenceImage)) return referenceImage; 
        const response = await fetch("/api/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt, seed: lockedSeed }),
        });
        const data = await response.json();
        return data.imageUrl || null;
      });

      const results = await Promise.all(fetchPromises);
      setImages(results);
    } catch (error) {
      console.error("Fetch error:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleRegenerateSingle = async (indexToRedraw: number) => {
    if (!prompts[indexToRedraw].trim()) return;
    setRegeneratingIndex(indexToRedraw);
    const newRandomSeed = Math.floor(Math.random() * 1000000);

    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: prompts[indexToRedraw], seed: newRandomSeed }),
      });
      const data = await response.json();
      
      if (data.imageUrl) {
        setImages(prevImages => {
          const updated = [...prevImages];
          updated[indexToRedraw] = data.imageUrl;
          return updated;
        });
      }
    } catch (error) {
      console.error("Fetch error:", error);
    } finally {
      setRegeneratingIndex(null);
    }
  };

  useGSAP(() => {
    if (!loading && images.some(img => img !== null && img !== referenceImage) && regeneratingIndex === null) {
      gsap.from(".storyboard-row", {
        y: 30,
        opacity: 0,
        duration: 0.8,
        stagger: 0.15,
        ease: "power3.out",
        clearProps: "all" 
      });
    }
  }, { dependencies: [images, loading], scope: pageContainer });

  const exportPDF = () => {
    const doc = new jsPDF();
    
    // Page Header
    doc.setFont("helvetica", "bold");
    doc.setFontSize(22);
    doc.text(docTitle.toUpperCase(), 15, 20);
    
    doc.setFontSize(12);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(100, 100, 100);
    doc.text(`${docSubtitle.toUpperCase()} | ${docDate}`, 15, 28);
    
    doc.setTextColor(0, 0, 0);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text("PG: 1", 180, 20);
    
    let yOffset = 40;
    const rowHeight = 80; 

    images.forEach((img, index) => {
      if (img) {
        if (yOffset + rowHeight > 280) {
          doc.addPage();
          yOffset = 20;
          doc.setFont("helvetica", "bold");
          doc.setFontSize(14);
          doc.text(`PG: ${doc.getNumberOfPages()}`, 180, 20);
        }

        // --- DRAW THE GRID ---
        doc.setDrawColor(0, 0, 0); 
        doc.setLineWidth(1.0); 
        
        // Outer box
        doc.rect(15, yOffset, 180, rowHeight);
        
        // Vertical lines
        doc.line(30, yOffset, 30, yOffset + rowHeight);
        doc.line(130, yOffset, 130, yOffset + rowHeight);

        // Horizontal lines
        doc.line(15, yOffset + 25, 30, yOffset + 25);
        doc.line(130, yOffset + 40, 195, yOffset + 40);

        // --- ADD TEXT LABELS ---
        doc.setFontSize(9);
        doc.setFont("helvetica", "bold");
        
        doc.text("SC#", 17, yOffset + 6);
        doc.text("1", 21, yOffset + 18); 
        
        doc.text("PANEL", 17, yOffset + 31);
        doc.text(`${index + 1}`, 22, yOffset + 45); 

        doc.text("DIALOGUE:", 132, yOffset + 6);
        doc.text("ACTION / NOTES:", 132, yOffset + 46);

        // --- ADD PROMPT DATA ---
        doc.setFontSize(10);
        doc.setFont("helvetica", "normal");
        
        const promptText = (index === 0 && referenceImage) ? "Using uploaded reference image." : prompts[index];
        const textLines = doc.splitTextToSize(promptText, 60); 
        doc.text(textLines, 132, yOffset + 53);

        // --- ADD IMAGE ---
        doc.setLineWidth(0.2);
        doc.setLineDashPattern([1, 1], 0);
        doc.rect(35, yOffset + 5, 90, 70);
        doc.setLineDashPattern([], 0); 

        doc.addImage(img, "JPEG", 37, yOffset + 7, 86, 66);
        
        yOffset += rowHeight;
      }
    });
    
    const safeFilename = docTitle.replace(/[^a-z0-9]/gi, '_').toLowerCase() || 'storyboard';
    doc.save(`${safeFilename}_sequence.pdf`);
  };

  const isComplete = images.every(img => img !== null);
  const isReadyToGenerate = !prompts.every(p => p.trim() === "") || referenceImage;

  const scrollToApp = () => {
    document.getElementById("app-interface")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <main className="bg-neutral-900 font-sans selection:bg-neutral-700 selection:text-white">
      
      {/* 3D HERO SECTION */}
      <section 
        className="min-h-screen flex flex-col items-center justify-center relative px-4 overflow-hidden perspective-[1200px]"
        onMouseMove={handleMouseMove}
      >
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div 
            className="absolute w-[300px] h-[400px] md:w-[400px] md:h-[500px] border border-neutral-800 bg-neutral-900/40 rounded-lg shadow-2xl transition-transform duration-100 ease-out"
            style={{ 
              transform: `rotateX(${mousePos.y * -10}deg) rotateY(${mousePos.x * 10}deg) translateZ(-200px) translateX(${mousePos.x * -20}px) translateY(${mousePos.y * -20}px)` 
            }}
          >
            <div className="w-full h-full bg-[linear-gradient(to_right,#262626_1px,transparent_1px),linear-gradient(to_bottom,#262626_1px,transparent_1px)] bg-[size:2rem_2rem] opacity-30 rounded-lg"></div>
          </div>

          <div 
            className="absolute w-[280px] h-[380px] md:w-[380px] md:h-[480px] border-2 border-neutral-700 bg-neutral-800/10 backdrop-blur-sm rounded-lg shadow-2xl transition-transform duration-100 ease-out flex items-center justify-center"
            style={{ 
              transform: `rotateX(${mousePos.y * -15}deg) rotateY(${mousePos.x * 15}deg) translateZ(50px) translateX(${mousePos.x * 30}px) translateY(${mousePos.y * 30}px)` 
            }}
          >
            <div className="w-3/4 h-1/2 border-2 border-dashed border-neutral-600 rounded flex items-center justify-center">
              <span className="text-neutral-600 font-bold uppercase tracking-widest text-xs">Drop Asset</span>
            </div>
          </div>
        </div>

        <div className="text-center z-10 pointer-events-none">
          <h1 className="text-5xl md:text-8xl lg:text-9xl font-black text-white tracking-tighter uppercase mb-4 drop-shadow-2xl">
            Storyboard<span className="text-neutral-500">-</span>Viz
          </h1>
          <p className="text-neutral-400 font-bold tracking-widest uppercase text-sm md:text-base bg-neutral-900/50 inline-block px-4 py-1 rounded backdrop-blur-md">
            Cinematic AI Pre-Production
          </p>
        </div>

        <button 
          onClick={scrollToApp}
          className="absolute bottom-12 text-neutral-500 hover:text-white transition-colors animate-bounce flex flex-col items-center gap-2 z-20"
        >
          <span className="text-xs font-bold uppercase tracking-widest">Begin</span>
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
          </svg>
        </button>
        
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#171717_1px,transparent_1px),linear-gradient(to_bottom,#171717_1px,transparent_1px)] bg-[size:4rem_4rem] opacity-20 pointer-events-none -z-10"></div>
      </section>

      {/* APPLICATION INTERFACE */}
      <div id="app-interface" className="min-h-screen pb-20 relative">
        
        <div className="sticky top-0 z-50 bg-neutral-900/95 backdrop-blur-md border-b border-neutral-800 p-4 shadow-xl">
          <div className="max-w-5xl mx-auto flex flex-col sm:flex-row justify-between items-center gap-4">
            <div className="flex items-center gap-4">
              <h2 className="text-xl font-black text-white tracking-widest uppercase">Storyboard-Viz</h2>
              <div className="w-px h-6 bg-neutral-800 hidden sm:block"></div>
              <input type="file" accept="image/*" className="hidden" ref={fileInputRef} onChange={handleImageUpload} />
              <button 
                onClick={() => fileInputRef.current?.click()} 
                className="text-xs font-bold uppercase tracking-wider bg-neutral-800 hover:bg-neutral-700 text-neutral-300 py-2 px-4 rounded transition-colors border border-neutral-700"
              >
                {referenceImage ? "Change Ref" : "+ Upload Ref"}
              </button>
              {referenceImage && <span className="text-green-500 text-xs font-bold hidden md:inline">Ref Locked to Scene 1</span>}
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto">
              {isComplete && !loading && regeneratingIndex === null && (
                <button 
                  onClick={exportPDF} 
                  className="flex-1 sm:flex-none bg-neutral-100 hover:bg-white text-neutral-900 text-sm font-bold uppercase tracking-wider py-2 px-6 rounded transition-colors"
                >
                  Download PDF
                </button>
              )}
              <button 
                onClick={handleGenerateAll}
                disabled={loading || regeneratingIndex !== null || !isReadyToGenerate}
                className="flex-1 sm:flex-none bg-blue-600 hover:bg-blue-500 disabled:bg-neutral-800 disabled:text-neutral-500 text-white text-sm font-bold uppercase tracking-wider py-2 px-8 rounded transition-colors"
              >
                {loading ? "Drawing..." : "Generate Board"}
              </button>
            </div>
          </div>
        </div>

        <div className="max-w-5xl mx-auto mt-12 bg-[#f4f4f0] text-neutral-900 shadow-2xl p-8 md:p-12 relative" ref={pageContainer}>
          
          <div className="border-b-4 border-neutral-900 pb-6 mb-12 flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
            <div className="w-full md:w-2/3">
              <input 
                type="text" 
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="ENTER TITLE..."
                className="w-full bg-transparent text-5xl font-black uppercase tracking-tighter leading-none focus:outline-none focus:border-b-2 focus:border-neutral-300 transition-colors placeholder:text-neutral-300"
              />
              <input 
                type="text"
                value={docSubtitle}
                onChange={(e) => setDocSubtitle(e.target.value)}
                placeholder="ENTER SUBTITLE..."
                className="w-full bg-transparent text-neutral-500 hover:text-neutral-700 focus:text-neutral-900 font-bold uppercase tracking-widest mt-2 text-sm focus:outline-none transition-colors placeholder:text-neutral-300"
              />
            </div>
            <div className="text-left md:text-right w-full md:w-48 group">
              <p className="text-neutral-400 font-bold text-sm tracking-widest uppercase mb-1 transition-colors group-hover:text-neutral-600">Date</p>
              <input 
                type="text"
                value={docDate}
                onChange={(e) => setDocDate(e.target.value)}
                className="w-full bg-transparent text-neutral-900 font-black text-xl md:text-right focus:outline-none focus:border-b-2 focus:border-neutral-300 transition-colors"
              />
            </div>
          </div>

          <div className="flex flex-col gap-6">
            {prompts.map((prompt, index) => (
              <div key={index} className="storyboard-row flex flex-col md:flex-row gap-0 items-stretch border-2 border-neutral-900 rounded-lg overflow-hidden group">
                
                {/* SC# & PANEL Column */}
                <div className="w-full md:w-36 shrink-0 bg-neutral-100 p-4 border-b-2 md:border-b-0 md:border-r-2 border-neutral-900 flex flex-col gap-6 justify-between">
                  <div>
                    <label className="text-xs font-bold text-neutral-500 uppercase tracking-widest mb-1 block">SC#</label>
                    <p className="text-3xl font-black text-neutral-900">1</p>
                  </div>
                  <div className="border-t-2 border-neutral-300 pt-4">
                    <label className="text-xs font-bold text-neutral-500 uppercase tracking-widest mb-1 block">PANEL</label>
                    <p className="text-xl font-bold text-neutral-900">{index + 1}</p>
                  </div>
                </div>

                {/* Drawing Area */}
                <div className="flex-1 shrink-0 p-4 border-b-2 md:border-b-0 md:border-r-2 border-neutral-900 bg-white relative">
                  <div className="aspect-[4/3] w-full border-2 border-dashed border-neutral-900/40 group-hover:border-neutral-900/80 transition-colors overflow-hidden relative rounded-md bg-neutral-50">
                    
                    {(loading && !images[index]) || regeneratingIndex === index ? (
                      <div className="absolute inset-0 bg-neutral-100 flex flex-col items-center justify-center z-10">
                        <div className="w-8 h-8 border-4 border-neutral-300 border-t-neutral-900 rounded-full animate-spin mb-3"></div>
                        <span className="text-neutral-900 font-black tracking-widest uppercase text-xs">
                          {regeneratingIndex === index ? "Redrawing..." : "Drafting..."}
                        </span>
                      </div>
                    ) : images[index] ? (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={images[index]!} alt={`Scene ${index + 1}`} className="w-full h-full object-cover grayscale contrast-125" />
                        
                        {!(index === 0 && referenceImage) && (
                          <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center backdrop-blur-sm">
                            <button 
                              onClick={() => handleRegenerateSingle(index)}
                              className="bg-white text-black px-6 py-3 rounded text-sm font-black uppercase tracking-wider transform hover:scale-105 transition-transform shadow-xl border-2 border-black"
                            >
                              🔄 Redraw
                            </button>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="text-neutral-200 font-black text-6xl">{index + 1}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Dialogue & Action Column */}
                <div className="w-full md:w-72 shrink-0 flex flex-col justify-between bg-neutral-100/40">
                  <div className="p-4 flex-1">
                    <label className="text-xs font-bold text-neutral-500 uppercase tracking-widest mb-2 block">DIALOGUE:</label>
                    <textarea 
                      rows={3}
                      placeholder="Enter spoken dialogue..."
                      className="w-full bg-transparent p-0 text-neutral-800 text-sm leading-relaxed focus:outline-none resize-none disabled:opacity-50 placeholder:text-neutral-400"
                    />
                  </div>

                  <div className="border-t-2 border-neutral-900 p-4 flex-1">
                    <label className="text-xs font-bold text-neutral-500 uppercase tracking-widest mb-2 block">ACTION / NOTES:</label>
                    <textarea 
                      rows={4}
                      placeholder={index === 0 && referenceImage ? "Using uploaded reference image..." : "Describe camera movement, action..."} 
                      className="w-full bg-transparent p-0 text-neutral-800 text-sm leading-relaxed focus:outline-none resize-none transition-colors disabled:opacity-50 placeholder:text-neutral-400"
                      value={index === 0 && referenceImage ? "" : prompt}
                      onChange={(e) => handlePromptChange(index, e.target.value)}
                      disabled={index === 0 && referenceImage !== null}
                    />
                  </div>
                </div>

              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}