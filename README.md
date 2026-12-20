

<div align="center">
  <img src="https://github.com/user-attachments/assets/26e1c845-ea83-4866-964a-27b4c60f9fce" alt="Project Logo" style="max-width: 100%; height: auto;">
  <h1><strong>TensorForce</strong> - An ML-based automated stock trading platform.<br>
  <!-- TensorForce -->
  </h1>
</div>

<hr>
<div align="center">

![Website](https://img.shields.io/website?url=https%3A%2F%2Ftensorforce.vercel.app%2F)
![GitHub issues](https://img.shields.io/github/issues/manascb1344/TensorForce)
![GitHub language count](https://img.shields.io/github/languages/count/manascb1344/TensorForce)
![GitHub top language](https://img.shields.io/github/languages/top/manascb1344/TensorForce)
![GitHub issues](https://img.shields.io/github/issues/manascb1344/TensorForce)
![GitHub repo size](https://img.shields.io/github/repo-size/manascb1344/TensorForce)
![GitHub License](https://img.shields.io/github/license/manascb1344/TensorForce)
![GitHub forks](https://img.shields.io/github/forks/manascb1344/TensorForce)
![GitHub Repo stars](https://img.shields.io/github/stars/manascb1344/TensorForce)

</div>

<details>
<summary>Table of Contents</summary>

- [Description](#description)
- [Links](#links)
- [Tech Stack](#tech-stack)
- [Future Scope](#future-scope)
- [Applications](#applications)
- [Project Setup](#project-setup)
- [Usage](#usage)
- [Team Members](#team-members)
- [Mentors](#mentors)
- [Screenshots](#screenshots)

</details>

## 📝 Description

Are you a trader who doesn't get the time to actively execute each trade or an ML programmer with a knack for building stock trading models but don't have the capabilities to deploy them? Fret not, for TensorForce has got your back!
TensorForce is an ML-based web application designed to let users invest in various stocks using Machine Learning models to execute trades on their behalf without human intervention. Along with using the in-house built models, it also is a marketplace from which users can purchase other models from developers, which will cater to users with varied trading preferences and strategies, expanding the platform's appeal. The cutting-edge Dashboard UI and the auxiliary features such as the sentiment analysis and the Stock charts viewer provide a seamless experience for the users to monitor their portfolios and trades and analyze the current market sentiment effectively, making TensorForce a one-stop shop for users fascinated with smart trading and investing.

#### Features

1. Dashboard
2. Sentiment Analysis
3. Heatmap
4. Shop
5. News
6. Stock Charts

## 🎥 Demo Video

https://github.com/user-attachments/assets/b0a37842-fda3-4e89-b87c-ac856ec28774


## 🔗 Links

- [GitHub Repository](https://github.com/manascb1344/TensorForce)
- [Demo Video](https://youtu.be/7jVUaw-HvNQ)
- [Drive Link to Screenshots of the project](https://drive.google.com/drive/folders/17N-3Atgk4PGumyFLUx3EZT02NXTWsrj_?usp=sharing)
- [Hosted Website Link](https://tensorforce.vercel.app/)
- [Hosted Backend Link](https://tensorforce-backend.onrender.com)

## 🤖 Tech-Stack

#### Front-end

- React 18 + Vite 5
- Tailwind CSS 3
- Auth0, MUI, AG Grid, ApexCharts
- React Router, React Toastify

#### Back-end

- Node.js + Express (ESM) + Mongoose
- MongoDB
- Python Flask (sentiment API)

#### Machine Learning

- Python 3.11 + TensorFlow/Keras
- PyTorch, scikit-learn, yfinance
- Jupyter Notebook
- Hugging Face Transformers (FinBERT / DistilBERT)

## 🔮 Future Scope

- An intraday trading bot which is trained on the historical intraday data of various stocks and will execute trades based on daily as well as intraday signals.
- An LLM chatbot fine-tuned to recent financial and economic news which can help users with the basics of investing and trading and also help them assess the performance of a particular company over the previous quarter or financial year.

## 💸 Applications

TensorForce has the potential to address several real-life problems and offer valuable applications in the field of stock trading and investing. Some of its possible applications include:

1. <strong>Automated Trading for Busy Individuals</strong>: TensorForce allows busy individuals who are interested in trading but lack the time to actively manage their portfolios to still participate in the stock market. By utilizing machine learning models to execute trades on behalf of users, TensorForce enables them to invest without needing to dedicate significant time to monitoring the market.

2. <strong>Algorithmic Trading for Efficient Execution</strong>: The use of machine learning models in TensorForce enables algorithmic trading strategies to be employed, which can execute trades with greater efficiency and speed than manual trading. This can potentially lead to improved trading performance and better capital utilization.

3. <strong>Access to Diverse Trading Strategies</strong>: The marketplace feature of TensorForce provides users with access to a variety of trading models developed by different developers. This allows users to explore and utilize diverse trading strategies tailored to their preferences and risk tolerance, enhancing their investment experience.

4. <strong>Portfolio Monitoring and Analysis</strong>: The dashboard UI of TensorForce offers users a comprehensive view of their portfolios, including performance metrics, asset allocation, and historical data. This enables users to monitor their investments effectively, identify trends, and adjust their strategies accordingly.

## 💲 Monetization Opportunities for Developers:

- Model Marketplace Fees: Developers who list their trading models on the marketplace can pay fees or commissions for each sale made through the platform.
- Premium Features: Certain training models or portfolio analysis tools can be offered as premium upgrades for users willing to pay an additional fee.

## Project Setup

### Prerequisites

- Node.js 20+ with Yarn 1 (`corepack prepare yarn@1.22.22 --activate`)
- Python 3.11 (recommended for TensorFlow)

1. Clone the repository:
   ```bash
   git clone https://github.com/manascb1344/TensorForce
   cd TensorForce
   ```
2. Configure environment variables:
   ```bash
   cp .env.example .env
   ```
   Fill in your own Auth0, Alpaca, Finnhub, FMP, EmailJS, MongoDB and ML credentials in `.env`. Never commit `.env`; rotate any key that has ever been committed.

### Frontend Setup

```bash
cd WebD
yarn install
```

### Backend Setup

```bash
cd backend
yarn install
```

The backend reads `.env` from the repository root (via `dotenv`) and stores MongoDB URIs and Alpaca keys in `MONGODB_URI`, `MONGODB_MODELS_URI`, `ALPACA_API_KEY`, `ALPACA_API_SECRET`, `APCA_API_KEY_ID` and `APCA_API_SECRET_KEY`.

Auth0 JWT verification, AES-256-GCM key encryption, ownership rules, the encrypted-key migration runbook and the per-user `/api/alpaca/*` proxy are documented in [docs/AUTH.md](docs/AUTH.md).

### Machine Learning Setup

```bash
cd ML
python3.11 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Model weights (`*.h5`), scalers, SavedModels, tuner results and generated CSVs are regenerable outputs and are not committed. Train models with `python -m tensorforce_ml train` from `ML/` (see [ML/README.md](ML/README.md)).

### Containerization & Deployment

Docker images, the local Docker Compose stack, Kubernetes manifests, and the gated CI/CD workflow with automatic rollback are documented in [deploy/README.md](deploy/README.md).

## Usage

### Frontend

```bash
cd WebD
yarn dev
```

Open `http://localhost:5173`. Production build: `yarn build`; checks: `yarn lint`, `yarn test`.

### Backend

```bash
cd backend
yarn dev
```

The API listens on `http://localhost:5000` (`GET /health` for a health check). The deployed backend is at `https://tensorforce-backend.onrender.com`. Checks: `yarn lint`, `yarn test`.

### Machine Learning

```bash
cd ML

# Sentiment API (port 5050)
python -m tensorforce_ml serve-sentiment

# Bulk-train Nifty-500 symbol models into ML/models/
python -m tensorforce_ml train

# Serve predictions and signals (port 5001 by default)
python -m tensorforce_ml serve-predict
```

Full ML CLI reference and package layout: [ML/README.md](ML/README.md).

ML syntax check and unit tests: `python -m compileall -q ML`, `python -m pytest ML/tests -q`.

## 👨‍💻 Team Members

- [Manas Bavaskar](https://github.com/manascb1344): Email: mcbavaskar_b22@it.vjti.ac.in
- [Yash Kadam](https://github.com/kyash99252): Email: yskadam_b22@it.vjti.ac.in
- [Soham Mukane](https://github.com/ssmukane12): Email: ssmukane_b22@it.vjti.ac.in
- [Aarya Bodas](https://github.com/aarya-16): Email: aabodas_b22@it.vjti.ac.in

## 📱 Screenshots

![Landing page](https://github.com/manascb1344/TensorForce/assets/145715221/17374709-5dc5-4f81-a5f1-c45c9225c49a)
![Home dashboard](https://github.com/manascb1344/TensorForce/assets/145715221/64d105c3-e54d-41dc-ad9a-ef26ab22748a)
![Heatmap](https://github.com/manascb1344/TensorForce/assets/145715221/23750edc-f130-4a6b-b1d0-cbffa1653e9e)
![Stock positions](https://github.com/manascb1344/TensorForce/assets/145715221/12030b9a-1be5-4769-8e83-65ed99f5fccc)
![Financials](https://github.com/manascb1344/TensorForce/assets/145715221/24051bc5-682b-473a-a2ba-025307f3adcb)
![Financial news](https://github.com/manascb1344/TensorForce/assets/145715221/518d3c19-801b-4e2b-be52-2d93bf48436f)
![Stock positions](https://github.com/manascb1344/TensorForce/assets/145715221/ab2bebb0-135f-40e1-b7f3-0aad9a20a803)

## 🤝 Want to Contribute?

We welcome contributions to TensorForce! If you're interested in helping out, please check out our [Contributing Guide](contributing.md) for more information on how to get started.
