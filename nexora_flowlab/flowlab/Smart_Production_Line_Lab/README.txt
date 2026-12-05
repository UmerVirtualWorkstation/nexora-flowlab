SMART PRODUCTION LINE LAB - COMPLETE EDITABLE SOURCE
===================================================
Project: Reducing Bottlenecks and WIP in a Smart Production Line
Using Modeling, Simulation, PLC and Python.

QUICK START - WINDOWS
---------------------
1. Extract the ENTIRE folder from the RAR archive. Do not run from inside WinRAR.
2. Double-click START_WINDOWS.bat.
3. The lab opens at http://127.0.0.1:8000/ in your browser.
4. Keep the terminal window open while using the lab. Ctrl+C stops it.

Requires Python 3.10 or newer, plus a modern Chrome/Edge/Firefox browser.
Works with Python 3.14. No pip installation, account, or internet is needed.

If double-click does not work, open this folder in VS Code, open Terminal,
and run ONE of these commands:

    py -3 app.py
    python app.py

On macOS/Linux:

    python3 app.py

The server binds to 127.0.0.1, so it is accessible on your own computer.
If port 8000 is busy:

    python app.py --port 8001

Then open http://127.0.0.1:8001/.

IMPORTANT: To use the Python backend, launch app.py or START_WINDOWS.bat.
Opening templates/index.html directly will not start Python.

BROWSER-ONLY ALTERNATIVE
------------------------
Open OPEN_WITHOUT_PYTHON.html if you want the earlier standalone version.
It uses JavaScript calculations and does not need a server. The Python edition
uses the same interface, controls, equations, and simulation rules.

SOURCE FILES - WHAT TO EDIT
---------------------------
app.py                      Python local web server and JSON API routes
simulation.py               Python discrete-event model and calculations
templates/index.html        Complete HTML page and teaching content
static/style.css            Complete CSS, responsive and presentation layouts
static/app.js               Controls, API calls, graphs, replay, comparison UI
static/config.js            Frontend defaults and bounds (no simulation engine)
START_WINDOWS.bat           Windows double-click launcher
start_mac_linux.sh          macOS/Linux launcher
requirements.txt            No third-party dependencies required
tests/test_lab.py           Simulation and API checks
VALIDATION.txt              Verification results for this package
OPEN_WITHOUT_PYTHON.html    Earlier standalone browser version

Open the entire folder in VS Code. After editing HTML, CSS, or JS, refresh the
browser. After editing Python, stop the server and start it again.
If changing default settings, update both simulation.py and static/config.js.
Saved settings can override defaults; click Reset to restore the defaults.
Settings and baseline are saved in your own browser's local storage.
Changing the local port creates a separate browser storage location.

HOW THE PYTHON BACKEND WORKS
----------------------------
Browser controls -> POST /api/compare -> simulation.py -> JSON results
-> app.js redraws metric cards, queues, station states, and graphs.

GET /api/health       Returns backend status.
GET /api/defaults     Returns default inputs.
POST /api/simulate    Body: {"config": {"times": [35,70,40], "arrival": 72}}
POST /api/compare     Body: {"config": {"fixture": true}, "baseline": {}}

Inputs:
- times: preparation, assembly, testing seconds per unit (10 to 180).
- arrival: equally spaced customer orders per hour (10 to 180).
- buffer: capacity of EACH inter-station buffer (0 to 20).
- duration: run length in minutes (15 to 120).
- fixture: true reduces assembly processing time by 30%.
- parallel: true gives assembly two identical parallel workers.
- pull: true limits total units released into the line.
- limit: maximum released WIP when pull is enabled (1 to 20).
- variation: true adds repeatable triangular cycle variation up to +/-20%.

MODEL DEFINITIONS
------------------
WIP includes processing, blocked units, and the two internal buffers.
Customer orders waiting outside preparation are external backlog, not WIP.
Capacity = workers * 3600 / processing seconds per unit.
Throughput = completed units / run hours.
Utilization is processing time / available worker time; blocking is separate.
Average WIP and queues are weighted by time, not by count of observations.
A finished job blocks its worker when it cannot move downstream.
Zero buffer capacity allows direct handoff to an available downstream worker.
Average flow time begins when preparation starts and uses completed units only.
Order-to-finish time also includes the wait before release.
Every experiment starts empty; unfinished work stays in WIP at the horizon.
The replay uses five-second observations of the event-driven model.

PRESENTATION DEMO
-----------------
1. Click Reset: assembly is the constraint; output is 50 units in 60 minutes.
2. Point to Buffer A, processing utilization, blocked time, and WIP.
3. Reduce preparation time: assembly remains the limiting station.
4. Reset, then Try a balanced line: assembly fixture + WIP limit 5.
5. Open Compare: 70 completed units; average WIP falls from 7.52 to 2.45.
6. Try a WIP limit of 1: stations cannot overlap sufficiently; output falls.
7. Add an assembly station: the lowest station capacity moves to testing.

ASSUMPTIONS
------------
Illustrative teaching model, not measured factory data. One product type,
no breakdowns, scrap, rework, setup, transport time, or warm-up period.
The lab does not connect to a physical PLC, MATLAB, or factory equipment.
PLC/Structured Text and Python examples in The concepts explain the release rule.
An actual hardware system needs its own verified control and safety logic.

RUN THE CHECKS
---------------
    python -m unittest discover -s tests -v

Keep the full folder together when copying it to a USB or another computer.
