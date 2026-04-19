import React, { useState, useRef } from 'react';
import { Leaf, Upload, MessageCircle, Send, X, Camera, Scan, Sparkles } from 'lucide-react';
import { BarChart, Bar, Cell, XAxis, YAxis, Tooltip as RechartsTooltip, ResponsiveContainer, CartesianGrid, LineChart, Line } from 'recharts';

interface PredictionResponse {
  predicted_demand: number;
  available_supply: number;
  status: string;
  alert_type: string;
  recommendation: string;
  difference: number;
}

export default function App() {
  const [region, setRegion] = useState('North');
  const [crop, setCrop] = useState('Wheat');
  const [season, setSeason] = useState('Rabi');
  const [rainfall, setRainfall] = useState(150);
  const [area, setArea] = useState(500);
  
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PredictionResponse | null>(null);
  
  const [showAdmin, setShowAdmin] = useState(false);
  const [uploadStatus, setUploadStatus] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [showChat, setShowChat] = useState(false);
  const [chatMessages, setChatMessages] = useState<{sender: 'bot' | 'user', text: string}[]>([
    { sender: 'bot', text: 'Hi! Need help with seed supply?' }
  ]);
  const [chatInput, setChatInput] = useState('');

  const [activeTab, setActiveTab] = useState<'predict' | 'analyze'>('predict');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [analyzingImage, setAnalyzingImage] = useState(false);
  const [imageAnalysis, setImageAnalysis] = useState<string | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const handlePredict = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setResult(null);

    try {
      const res = await fetch('/api/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ region, crop, season, rainfall: Number(rainfall), area: Number(area) })
      });
      const data = await res.json();
      setResult(data);
    } catch (err) {
      console.error(err);
      alert("Error predicting demand");
    } finally {
      setLoading(false);
    }
  };

  const handleCsvUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fileInputRef.current?.files?.[0]) return;

    const formData = new FormData();
    formData.append('file', fileInputRef.current.files[0]);

    setUploadStatus('Uploading...');
    try {
      const res = await fetch('/api/upload-csv', {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      setUploadStatus(data.message || 'Error occurred');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      setUploadStatus('Error uploading file');
    }
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    setImageFile(file);
    const reader = new FileReader();
    reader.onload = (event) => {
      setImagePreview(event.target?.result as string);
    };
    reader.readAsDataURL(file);
    setImageAnalysis(null); // reset prior analysis
  };

  const handleAnalyzeImage = async () => {
    if (!imageFile) return;
    
    setAnalyzingImage(true);
    const formData = new FormData();
    formData.append('image', imageFile);

    try {
      const res = await fetch('/api/analyze-image', {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      setImageAnalysis(data.analysis || 'No analysis provided.');
    } catch (err) {
      console.error(err);
      setImageAnalysis('Error analyzing image. Please try again.');
    } finally {
      setAnalyzingImage(false);
    }
  };

  const sendChatMessage = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!chatInput.trim()) return;

    const msg = chatInput.trim();
    setChatMessages(prev => [...prev, { sender: 'user', text: msg }]);
    setChatInput('');

    setTimeout(() => {
      let reply = "I can help you predict seed demand. Try the What-if Simulator on the dashboard!";
      const lowerMsg = msg.toLowerCase();
      if (lowerMsg.includes("shortage")) reply = "If there's a shortage, consider planting alternative crops like Millets or Barley.";
      else if (lowerMsg.includes("hello") || lowerMsg.includes("hi")) reply = "Hello! Welcome to SeedSense AI.";
      
      setChatMessages(prev => [...prev, { sender: 'bot', text: reply }]);
    }, 800);
  };

  const barData = result ? [
    { name: 'Predicted Demand', value: result.predicted_demand, fill: '#dc3545' },
    { name: 'Available Supply', value: result.available_supply, fill: '#198754' }
  ] : [];

  const lineData = result ? [
    { year: '2020', demand: result.predicted_demand * 0.8 },
    { year: '2021', demand: result.predicted_demand * 0.9 },
    { year: '2022', demand: result.predicted_demand * 0.85 },
    { year: '2023', demand: result.predicted_demand * 0.95 },
    { year: '2024', demand: result.predicted_demand },
  ] : [];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans flex flex-col">
      {/* Navbar */}
      <header className="h-16 bg-white border-b border-slate-200 px-8 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 font-bold text-xl text-emerald-500">
          <Leaf className="h-6 w-6" />
          <span>SeedSense AI</span>
        </div>
        <button 
          onClick={() => setShowAdmin(!showAdmin)}
          className="text-sm font-medium text-slate-500 border border-slate-200 px-3 py-1.5 rounded-md hover:bg-slate-50 transition-colors"
        >
          Admin Console
        </button>
      </header>

      <main className="flex-1 max-w-5xl mx-auto w-full p-6 flex flex-col gap-6">
        
        {/* Admin Panel */}
        {showAdmin && (
          <div className="bg-white rounded-xl border border-slate-200 p-6 animate-in fade-in slide-in-from-top-4">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500 mb-4 flex items-center gap-2">
              <Upload className="h-4 w-4" />
              <span>Admin: Upload Historical Data</span>
            </h2>
            <form onSubmit={handleCsvUpload} className="flex items-center gap-4">
              <input 
                type="file" 
                accept=".csv"
                ref={fileInputRef}
                required
                className="block w-full max-w-md text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100"
              />
              <button 
                type="submit" 
                className="px-4 py-2 bg-emerald-500 text-white font-semibold rounded-md hover:bg-emerald-600 transition"
              >
                Upload CSV
              </button>
              {uploadStatus && <span className="text-sm font-medium text-emerald-600">{uploadStatus}</span>}
            </form>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6 flex-1">
          
          {/* Input Sidebar */}
          <aside className="flex flex-col gap-5">
            <div className="bg-white rounded-xl border border-slate-200 shadow-[0_1px_3px_rgba(0,0,0,0.05)] overflow-hidden">
              <div className="flex border-b border-slate-200">
                <button
                  onClick={() => setActiveTab('predict')}
                  className={"flex-1 py-3 text-xs font-semibold uppercase tracking-wide transition-colors " + (activeTab === 'predict' ? 'bg-emerald-50 text-emerald-600 border-b-2 border-emerald-500' : 'text-slate-500 hover:bg-slate-50')}
                >
                  Predict
                </button>
                <button
                  onClick={() => setActiveTab('analyze')}
                  className={"flex-1 py-3 flex justify-center items-center gap-1.5 text-xs font-semibold uppercase tracking-wide transition-colors " + (activeTab === 'analyze' ? 'bg-emerald-50 text-emerald-600 border-b-2 border-emerald-500' : 'text-slate-500 hover:bg-slate-50')}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Analyze Image
                </button>
              </div>

              {activeTab === 'predict' ? (
                <div className="p-5">
                  <form onSubmit={handlePredict} className="space-y-3">
                
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Target Region</label>
                  <select value={region} onChange={e => setRegion(e.target.value)} className="w-full border-slate-200 rounded-md p-2 border bg-white text-sm outline-none focus:border-emerald-500">
                    <option value="North">North</option>
                    <option value="South">South</option>
                    <option value="East">East</option>
                    <option value="West">West</option>
                  </select>
                </div>
                
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Primary Crop</label>
                  <select value={crop} onChange={e => setCrop(e.target.value)} className="w-full border-slate-200 rounded-md p-2 border bg-white text-sm outline-none focus:border-emerald-500">
                    <option value="Wheat">Wheat</option>
                    <option value="Rice">Rice</option>
                    <option value="Cotton">Cotton</option>
                    <option value="Maize">Maize</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Season</label>
                  <select value={season} onChange={e => setSeason(e.target.value)} className="w-full border-slate-200 rounded-md p-2 border bg-white text-sm outline-none focus:border-emerald-500">
                    <option value="Rabi">Rabi</option>
                    <option value="Kharif">Kharif</option>
                    <option value="Zaid">Zaid</option>
                  </select>
                </div>

                <div className="pt-2 mt-5">
                  <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500 mb-4">What-if Simulator</h3>
                  
                  <div className="mb-3">
                    <label className="flex justify-between items-center text-xs font-semibold text-slate-500 mb-1">
                      <span>Rainfall Forecast</span>
                      <span className="font-bold text-emerald-600">{rainfall} mm</span>
                    </label>
                    <input 
                      type="range" min="50" max="1000" 
                      value={rainfall} onChange={e => setRainfall(Number(e.target.value))} 
                      className="w-full accent-emerald-500"
                    />
                  </div>

                  <div className="mb-6">
                    <label className="flex justify-between items-center text-xs font-semibold text-slate-500 mb-1">
                      <span>Cultivation Area</span>
                      <span className="font-bold text-emerald-600">{area} Ha</span>
                    </label>
                    <input 
                      type="range" min="100" max="2000" 
                      value={area} onChange={e => setArea(Number(e.target.value))} 
                      className="w-full accent-emerald-500"
                    />
                  </div>
                </div>

                <button 
                  type="submit" 
                  disabled={loading}
                  className="w-full py-3 mt-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg font-semibold shadow-sm transition disabled:opacity-70 flex justify-center items-center cursor-pointer"
                >
                  {loading ? (
                    <span className="animate-spin h-5 w-5 border-2 border-white border-t-transparent rounded-full"></span>
                  ) : 'Run Prediction Engine'}
                </button>
              </form>
            </div>
            ) : (
              <div className="p-5 space-y-4">
                <div className="text-center">
                  <Scan className="h-10 w-10 mx-auto text-emerald-200 mb-2" />
                  <p className="text-xs text-slate-500 mb-4 leading-relaxed">Upload a picture of your crops to let Gemini identify diseases, assess health, and offer advice.</p>
                </div>
                
                <input 
                  type="file" 
                  accept="image/*"
                  ref={imageInputRef}
                  onChange={handleImageChange}
                  className="hidden"
                />
                
                {!imagePreview ? (
                  <button 
                    onClick={() => imageInputRef.current?.click()}
                    className="w-full flex flex-col items-center justify-center gap-2 py-8 border-2 border-dashed border-slate-200 rounded-xl hover:border-emerald-400 hover:bg-emerald-50 transition-colors text-slate-500 cursor-pointer"
                  >
                    <Camera className="h-6 w-6 text-slate-400" />
                    <span className="text-sm font-medium">Capture or Upload</span>
                  </button>
                ) : (
                  <div className="space-y-3">
                    <div className="relative rounded-xl overflow-hidden border border-slate-200 group">
                      <img src={imagePreview} alt="Crop" className="w-full h-48 object-cover" />
                      <button 
                        onClick={() => { setImagePreview(null); setImageFile(null); setImageAnalysis(null); }}
                        className="absolute top-2 right-2 p-1.5 bg-black/50 hover:bg-black/70 text-white rounded-full backdrop-blur-sm transition-colors opacity-0 group-hover:opacity-100 cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    
                    <button 
                      onClick={handleAnalyzeImage}
                      disabled={analyzingImage || !!imageAnalysis}
                      className="w-full py-3 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg font-semibold shadow-sm transition disabled:opacity-70 flex justify-center items-center gap-2 cursor-pointer"
                    >
                      {analyzingImage ? (
                        <>
                          <span className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full"></span>
                          <span>Analyzing...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-4 w-4" />
                          <span>{imageAnalysis ? 'Analysis Complete' : 'Analyze with Gemini'}</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
                
                {imageAnalysis && (
                  <div className="mt-4 p-4 bg-emerald-50 border border-emerald-100 rounded-xl text-sm leading-relaxed text-slate-700">
                    <h3 className="font-bold text-emerald-700 mb-2 flex items-center gap-1.5">
                      <Sparkles className="h-4 w-4" /> Gemini Findings
                    </h3>
                    <p className="whitespace-pre-wrap">{imageAnalysis}</p>
                  </div>
                )}
              </div>
            )}
            </div>
          </aside>

          {/* Results Dashboard */}
          <div className="w-full lg:w-2/3">
            {!result && !loading && (
              <div className="h-full flex flex-col items-center justify-center text-slate-400 bg-white rounded-xl border border-slate-200 border-dashed p-12 py-32">
                <Leaf className="h-16 w-16 mb-4 text-slate-200" />
                <h3 className="text-xl font-medium text-slate-500 mb-2">Ready to Predict</h3>
                <p className="text-center max-w-sm">Select region, crop, and run the simulator to predict seed demand and view AI recommendations.</p>
              </div>
            )}

            {loading && (
              <div className="h-full flex flex-col items-center justify-center text-emerald-500 bg-white rounded-xl border border-slate-200 p-12 py-32">
                <div className="animate-spin h-10 w-10 border-4 border-emerald-500 border-t-transparent rounded-full mb-4"></div>
                <p className="font-medium animate-pulse">Analyzing AI Models...</p>
              </div>
            )}

            {result && !loading && (
              <div className="flex flex-col gap-6 animate-in fade-in duration-500">
                {/* Metrics */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="bg-white p-5 rounded-xl border border-slate-200 flex flex-col">
                    <span className="text-xs font-medium text-slate-500 mb-1">Predicted Demand</span>
                    <span className="text-3xl font-bold text-slate-800">{result.predicted_demand.toLocaleString()} <span className="text-sm font-normal text-slate-500">kg</span></span>
                  </div>
                  <div className="bg-white p-5 rounded-xl border border-slate-200 flex flex-col">
                    <span className="text-xs font-medium text-slate-500 mb-1">Inventory Supply</span>
                    <span className="text-3xl font-bold text-slate-800">{result.available_supply.toLocaleString()} <span className="text-sm font-normal text-slate-500">kg</span></span>
                  </div>
                  <div className={"flex flex-col justify-center p-5 rounded-xl border " + (result.alert_type === 'danger' ? 'bg-red-50 border-red-500 text-red-500' : 'bg-emerald-50 border-emerald-500 text-emerald-500')}>
                    <span className={"text-xs font-medium mb-1 " + (result.alert_type === 'danger' ? 'text-red-500' : 'text-slate-500')}>
                      {result.alert_type === 'danger' ? 'Shortage Alert' : 'Status Overview'}
                    </span>
                    <span className={"text-2xl font-bold " + (result.alert_type === 'danger' ? 'text-red-500' : 'text-slate-800')}>
                      {result.alert_type === 'danger' ? "-" + result.difference.toLocaleString() + " kg" : 'Sufficient'}
                    </span>
                  </div>
                </div>

                {/* AI Recommendation Banner */}
                {result.alert_type === 'danger' && (
                  <div className="bg-emerald-50 border border-emerald-500 p-4 rounded-lg flex items-start gap-3">
                    <div className="bg-emerald-500 text-white px-2 py-1 rounded text-xs font-bold uppercase">AI</div>
                    <div>
                      <h4 className="text-sm font-bold text-emerald-500 mb-1">Resource Optimization Strategy</h4>
                      <p className="text-[13px] text-slate-500 leading-relaxed">
                        {result.recommendation}
                      </p>
                    </div>
                  </div>
                )}

                {/* Charts */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 flex-1">
                  <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
                    <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500 mb-4 text-center">Demand vs Supply</h3>
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={barData} margin={{ top: 10, right: 10, left: 0, bottom: 20 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                          <XAxis dataKey="name" tick={{fontSize: 12}} axisLine={false} tickLine={false} stroke="#64748B" />
                          <YAxis tick={{fontSize: 12}} axisLine={false} tickLine={false} stroke="#64748B" />
                          <RechartsTooltip cursor={{fill: '#f8fafc'}} contentStyle={{borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'}} />
                          <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={60}>
                            {barData.map((entry, index) => (
                              <Cell key={"cell-" + index} fill={index === 0 ? '#10B981' : '#CBD5E1'} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
                    <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500 mb-4 text-center">Regional Demand Distribution</h3>
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={lineData} margin={{ top: 10, right: 10, left: 0, bottom: 20 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                          <XAxis dataKey="year" tick={{fontSize: 12}} axisLine={false} tickLine={false} stroke="#64748B" />
                          <YAxis tick={{fontSize: 12}} axisLine={false} tickLine={false} stroke="#64748B" />
                          <RechartsTooltip contentStyle={{borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'}} />
                          <Line type="monotone" dataKey="demand" stroke="#10B981" strokeWidth={3} dot={{r: 4, strokeWidth: 2}} activeDot={{r: 6}} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Floating Chat Widget */}
      <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end">
        {showChat && (
          <div className="bg-white w-80 rounded-2xl shadow-[0_8px_30px_rgb(0,0,0,0.12)] border border-slate-200 overflow-hidden mb-4 animate-in slide-in-from-bottom-4 duration-300">
            <div className="bg-emerald-50 text-emerald-700 p-4 flex justify-between items-center border-b border-emerald-100">
              <h3 className="font-semibold text-sm flex items-center gap-2"><MessageCircle className="h-4 w-4"/> AI Assistant</h3>
              <button onClick={() => setShowChat(false)} className="text-emerald-500 hover:text-emerald-700 transition-colors">
                <X className="h-5 w-5" />
              </button>
            </div>
            
            <div className="h-64 overflow-y-auto p-4 bg-slate-50 flex flex-col gap-3">
              {chatMessages.map((msg, i) => (
                <div key={i} className={"flex " + (msg.sender === 'user' ? 'justify-end' : 'justify-start')}>
                  <div className={"max-w-[85%] rounded-2xl px-4 py-2 text-[13px] leading-relaxed " + (
                    msg.sender === 'user' 
                      ? 'bg-emerald-500 text-white rounded-br-sm' 
                      : 'bg-white text-slate-700 border border-slate-200 shadow-sm rounded-bl-sm'
                  )}>
                    {msg.text}
                  </div>
                </div>
              ))}
            </div>
            
            <form onSubmit={sendChatMessage} className="p-3 bg-white border-t border-slate-200 flex gap-2">
              <input 
                type="text" 
                value={chatInput}
                onChange={e => setChatInput(e.target.value)}
                placeholder="Ask a question..." 
                className="flex-1 bg-slate-50 border border-slate-200 rounded-full px-4 py-2 text-sm focus:outline-none focus:border-emerald-500 focus:bg-white transition-colors"
              />
              <button 
                type="submit"
                disabled={!chatInput.trim()}
                className="bg-emerald-500 text-white rounded-full p-2 hover:bg-emerald-600 transition disabled:opacity-50 disabled:hover:bg-emerald-500 flex items-center justify-center shrink-0 w-9 h-9"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        )}
        
        <button 
          onClick={() => setShowChat(!showChat)}
          className={"h-12 w-12 rounded-full shadow-lg flex items-center justify-center text-white transition-transform hover:scale-105 active:scale-95 " + (
            showChat ? 'bg-slate-800' : 'bg-emerald-500 hover:bg-emerald-600'
          )}
        >
          {showChat ? <X className="h-5 w-5" /> : <MessageCircle className="h-5 w-5" />}
        </button>
      </div>
    </div>
  );
}
