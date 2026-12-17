"""Legacy feature-vector prediction endpoint (requires >= 2 feature rows for scaling)."""
import os
import sys

import numpy as np
from flask import Flask, jsonify, request
from tensorflow.keras.models import load_model

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from features import signal_from_probability

app = Flask(__name__)
MODEL_DIR = os.getenv(
    "MODEL_DIR",
    os.path.join(os.path.dirname(__file__), "..", "ManasTest", "models"),
)


@app.route("/predict/<symbol>", methods=["POST"])
def predict(symbol):
    try:
        model_path = os.path.join(MODEL_DIR, f"{symbol}.h5")
        classifier = load_model(model_path)

        data = request.get_json(force=True)
        features = np.array(data["features"], dtype=float)
        if features.ndim != 2 or features.shape[0] < 2:
            return (
                jsonify(
                    {"error": "Provide at least two feature rows to fit the scaler"}
                ),
                400,
            )

        from sklearn.preprocessing import StandardScaler

        scaler = StandardScaler().fit(features)
        features_scaled = scaler.transform(features[-1:])
        probability = float(
            np.asarray(classifier.predict(features_scaled)).reshape(-1)[0]
        )
        prediction = int(signal_from_probability([probability])[0])
        return jsonify({"prediction": prediction, "probability": probability})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


if __name__ == "__main__":
    app.run(port=int(os.getenv("PREDICT_PORT", "5003")))
