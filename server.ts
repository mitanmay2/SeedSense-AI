import express from 'express';
import multer from 'multer';
import Database from 'better-sqlite3';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import Papa from 'papaparse';
import fs from 'fs';
import MLR from 'ml-regression-multivariate-linear';
import { GoogleGenAI } from '@google/genai';

// Initialize Gemini
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database('seedsense.db');
db.pragma('journal_mode = WAL');

// Initialize schema
db.exec(`
  CREATE TABLE IF NOT EXISTS seeds_data (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    region TEXT,
    crop TEXT,
    season TEXT,
    available_quantity INTEGER
  );

  CREATE TABLE IF NOT EXISTS demand_data (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    region TEXT,
    crop TEXT,
    season TEXT,
    rainfall REAL,
    area REAL,
    historical_demand INTEGER
  );
`);

// Seed data if empty
const count = db.prepare('SELECT COUNT(*) as c FROM seeds_data').get() as {c: number};
if (count.c === 0) {
  const insert = db.prepare('INSERT INTO seeds_data (region, crop, season, available_quantity) VALUES (?, ?, ?, ?)');
  insert.run('North', 'Wheat', 'Rabi', 4000);
  insert.run('South', 'Rice', 'Kharif', 8000);
  insert.run('West', 'Cotton', 'Kharif', 1500);
  insert.run('East', 'Maize', 'Zaid', 2000);
  
  const insertDemand = db.prepare('INSERT INTO demand_data (region, crop, season, rainfall, area, historical_demand) VALUES (?, ?, ?, ?, ?, ?)');
  insertDemand.run('North', 'Wheat', 'Rabi', 120, 500, 4500);
  insertDemand.run('North', 'Wheat', 'Rabi', 110, 480, 4200);
  insertDemand.run('South', 'Rice', 'Kharif', 800, 1000, 9000);
  insertDemand.run('South', 'Rice', 'Kharif', 750, 950, 8500);
  insertDemand.run('West', 'Cotton', 'Kharif', 400, 600, 3000);
  insertDemand.run('West', 'Cotton', 'Kharif', 420, 620, 3200);
  insertDemand.run('East', 'Maize', 'Zaid', 300, 400, 1800);
  insertDemand.run('East', 'Maize', 'Zaid', 320, 410, 1900);
}

// Simple ML logic
let model: MLR | null = null;
let uniqueCategories: Record<string, string[]> = {
  region: [],
  crop: [],
  season: []
};

function trainModel() {
  const rows = db.prepare('SELECT * FROM demand_data').all() as any[];
  if (rows.length === 0) return;
  
  uniqueCategories.region = Array.from(new Set(rows.map(r => String(r.region))));
  uniqueCategories.crop = Array.from(new Set(rows.map(r => String(r.crop))));
  uniqueCategories.season = Array.from(new Set(rows.map(r => String(r.season))));
  
  const X: number[][] = [];
  const Y: number[][] = [];
  
  rows.forEach(row => {
    X.push(encodeFeatures(String(row.region), String(row.crop), String(row.season), Number(row.rainfall), Number(row.area)));
    Y.push([Number(row.historical_demand)]);
  });
  
  if (X.length > 0) {
    model = new MLR(X, Y);
    console.log("ML Model trained on " + X.length + " samples.");
  }
}

function encodeFeatures(region: string, crop: string, season: string, rainfall: number, area: number): number[] {
  const features: number[] = [];
  uniqueCategories.region.forEach(cat => features.push(region === cat ? 1 : 0));
  uniqueCategories.crop.forEach(cat => features.push(crop === cat ? 1 : 0));
  uniqueCategories.season.forEach(cat => features.push(season === cat ? 1 : 0));
  features.push(rainfall);
  features.push(area);
  return features;
}

trainModel();

const upload = multer({ dest: 'uploads/' });

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Predict endpoint
  app.post('/api/predict', (req, res) => {
    const { region, crop, season, rainfall, area } = req.body;
    
    let predicted_demand = 0;
    if (model) {
      const features = encodeFeatures(
        String(region), String(crop), String(season), 
        Number(rainfall || 0), Number(area || 0)
      );
      try {
        const pred = model.predict(features);
        predicted_demand = Math.max(0, Math.round(pred[0]));
      } catch (e) {
        console.error("Prediction error", e);
      }
    }

    const stmt = db.prepare('SELECT available_quantity FROM seeds_data WHERE region = ? AND crop = ? AND season = ? LIMIT 1');
    const result = stmt.get(region, crop, season) as { available_quantity: number } | undefined;
    const supply = result ? result.available_quantity : 0;

    let status = "Sufficient Supply";
    let alert_type = "success";
    let recommendation = "No action needed.";

    if (predicted_demand > supply) {
      status = "Shortage Alert";
      alert_type = "danger";
      const alt_crops: Record<string, string> = { "Wheat": "Barley/Oats", "Rice": "Millets", "Cotton": "Jute", "Maize": "Sorghum" };
      const alt = alt_crops[String(crop)] || "Drought-resistant variety";
      recommendation = "Consider suggesting " + alt + " to farmers. Source seeds from nearby regions.";
    }

    res.json({
      predicted_demand,
      available_supply: supply,
      status,
      alert_type,
      recommendation,
      difference: Math.abs(predicted_demand - supply)
    });
  });

  // Admin upload endpoint
  app.post('/api/upload-csv', upload.single('file'), (req, res) => {
    if (!req.file) {
      res.status(400).json({ message: 'No file uploaded' });
      return;
    }
    
    let inserted = 0;
    const fileContent = fs.readFileSync(req.file.path, 'utf8');
    Papa.parse(fileContent, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const insertStmt = db.prepare('INSERT INTO demand_data (region, crop, season, rainfall, area, historical_demand) VALUES (?, ?, ?, ?, ?, ?)');
        
        try {
          db.transaction(() => {
            for (const row of results.data as any[]) {
              insertStmt.run(row.region, row.crop, row.season, Number(row.rainfall), Number(row.area), Number(row.historical_demand));
              inserted++;
            }
          })();
          
          // Retrain model after bulk insert
          trainModel();
          res.json({ message: "Successfully inserted " + inserted + " rows into database and retrained model!" });
        } catch (e: any) {
          console.error("Upload error", e);
          res.status(500).json({ message: 'Error importing data', error: e.message });
        } finally {
          fs.unlinkSync(req.file!.path);
        }
      }
    });
  });

  // Image analysis endpoint
  app.post('/api/analyze-image', upload.single('image'), async (req, res) => {
    if (!req.file) {
      res.status(400).json({ message: 'No image uploaded' });
      return;
    }

    try {
      const mimeType = req.file.mimetype;
      const fileBytes = fs.readFileSync(req.file.path);
      const base64Image = fileBytes.toString('base64');
      
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-pro-preview',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: "Analyze this image of a crop or an aspect of agriculture. Describe what you see, identify any potential diseases or issues, assess the general health of the crop, and provide any relevant actionable recommendations for farmers."
              },
              {
                inlineData: {
                  data: base64Image,
                  mimeType: mimeType
                }
              }
            ]
          }
        ]
      });

      res.json({ analysis: response.text });
    } catch (e: any) {
      console.error("Gemini Analysis error", e);
      res.status(500).json({ message: 'Error analyzing image', error: e.message });
    } finally {
      if (req.file) {
        fs.unlinkSync(req.file.path);
      }
    }
  });

  // Basic API status
  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

  // Integration with Vite
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log("Server running on http://localhost:" + PORT);
  });
}

startServer();
