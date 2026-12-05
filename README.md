# nexora-flowlab
An offline Python-based Smart Production Line Modeling &amp; Simulation Lab for engineering students. Simulate production systems, identify bottlenecks, analyze throughput, utilization, WIP, and compare production scenarios. Includes Excel-based bottleneck analysis tools. Free educational project by NEXORA.
# NEXORA FlowLab
### Smart Production Line Modeling & Simulation Laboratory

**Practice. Learn. Simulate. Improve.**

FlowLab is a free, offline Python-based production line modeling and simulation tool developed by **NEXORA** to help engineering students understand industrial production systems through practical experimentation.

It provides an interactive environment where students can configure production parameters, simulate manufacturing operations, identify bottlenecks, and understand how different production conditions affect overall system performance.

---

## 🚀 Project Overview

Understanding production systems requires more than theoretical knowledge. FlowLab provides a practical way to experiment with manufacturing processes and explore the relationship between machines, processing times, buffers, and production capacity.

The application uses a local Python backend to perform simulation calculations while the browser provides an interactive interface for configuring and viewing results.

**No internet connection or external Python packages are required.**

## ✨ Key Features

- **Production Line Simulation:** Practice modeling manufacturing and production workflows.
- **Bottleneck Identification:** Identify production constraints and capacity limitations.
- **Parameter Configuration:** Experiment with machine settings, processing times, and buffer capacities.
- **Performance Analysis:** Explore production performance indicators such as throughput, WIP, and utilization.
- **Scenario Comparison:** Compare different production configurations and evaluate improvements.
- **Offline Operation:** Run the application locally without an internet connection.
- **Excel Bottleneck Analysis:** Use the accompanying Excel spreadsheet to practice production data analysis.

## 🏭 Production Line Model

The demonstration production system follows this workflow:

**Raw Material → Cutting → Buffer 1 → Drilling → Buffer 2 → Inspection**

Each production stage represents an operation within a manufacturing system.

Students can explore how processing times and buffer capacities influence production flow and system performance.

## 🛠️ Technologies Used

| Technology | Application |
|---|---|
| Python | Simulation engine and local backend |
| HTML | Application interface |
| CSS | Interface styling |
| JavaScript | Interactive controls and frontend |
| Excel | Bottleneck analysis and production data |

**Python Dependencies:** Standard library only. No additional pip packages required.

## 💻 Installation & Setup

### 1. Download the Repository

Clone the repository:

```bash
git clone https://github.com/UmerVirtualWorkstation/nexora-flowlab.git
```

Alternatively, download the repository as a ZIP file from GitHub and extract it.

### 2. Open the Project Folder

Open the extracted project directory in VS Code or your preferred code editor.

### 3. Run FlowLab

Make sure Python is installed on your computer.

Open the terminal inside the project directory and execute:

```bash
python app.py
```

### 4. Open the Application

The application will automatically open in your default browser.

If it does not open automatically, visit:

```text
http://127.0.0.1:8000/
```

**Important:** Keep the terminal running while using FlowLab.

To stop the application, press:

```text
Ctrl + C
```

## 📊 Excel Bottleneck Analysis Tool

Alongside FlowLab, this project provides an Excel-based bottleneck analysis tool for engineering students.

It helps students practice:

- Processing time analysis.
- Production capacity calculations.
- Identification of bottleneck operations.
- Comparison of production stages.
- Manufacturing system analysis.

The Excel tool complements the simulation application by providing spreadsheet-based industrial engineering practice.

## 🎓 Learning Applications

FlowLab is suitable for students studying:

- Industrial Engineering
- Mechanical Engineering
- Manufacturing Engineering
- Operations Research
- Modeling and Simulation
- Production and Operations Management
- Manufacturing Systems
