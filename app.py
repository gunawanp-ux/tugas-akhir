from flask import Flask, request, jsonify, render_template
from flask_cors import CORS
import joblib, re, os
import numpy as np
from Sastrawi.StopWordRemover.StopWordRemoverFactory import StopWordRemoverFactory
from Sastrawi.Stemmer.StemmerFactory import StemmerFactory

app = Flask(__name__)
CORS(app)

BASE = os.path.dirname(__file__)
svm = joblib.load(os.path.join(BASE, 'model', 'svm_model.pkl'))
tfidf = joblib.load(os.path.join(BASE, 'model', 'tfidf_model.pkl'))
remover = StopWordRemoverFactory().create_stop_word_remover()
stemmer = StemmerFactory().create_stemmer()

extra_stop = {
    'nya', 'ya', 'sih', 'nih', 'deh', 'lah', 'wah', 'eh', 'ah', 'oh', 'ih',
    'my', 'us', 'of', 'by', 'at', 'is', 'no', 'on', 'we', 'do', 'as', 'to', 'ok',
    'the', 'for', 'and', 'not', 'but', 'will', 'this', 'have', 'like', 'just',
}

KATA_HATE = [
    'tolol', 'goblok', 'anjing', 'bangsat', 'babi', 'bodoh', 'monyet',
    'idiot', 'sialan', 'brengsek', 'kampret', 'bajingan', 'setan',
]

KATA_NONHATE = [
    'cantik', 'bagus', 'ganteng', 'keren', 'pintar', 'baik', 'hebat',
    'lucu', 'manis', 'tampan', 'indah',
]

MODEL_INFO = {
    'akurasi': 97.44,
    'precision': 97.48,
    'recall': 97.44,
    'f1': 97.44,
    'auc': 99.34,
}

def preprocessing(teks):
    teks = str(teks).strip().lower()
    teks = re.sub(r'http\S+', '', teks)
    teks = re.sub(r'[^a-z\s]', '', teks)
    teks = re.sub(r'@\S+', '', teks)
    teks = re.sub(r'(.)\1{2,}', r'\1\1', teks)
    teks = re.sub(r'#\S+', '', teks)
    teks = re.sub(r'\s+', ' ', teks).strip()
    teks = remover.remove(teks)
    tokens = [t for t in teks.split() if t not in extra_stop and len(t) > 2]
    teks = ' '.join(tokens)
    return stemmer.stem(teks)

def buat_penjelasan(teks_asli, pred, prob_hate, prob_nonhate, top_words):
    teks_lower = teks_asli.lower()
    kata_hate_ketemu = [k for k in KATA_HATE if k in teks_lower]
    kata_nonhate_ketemu = [k for k in KATA_NONHATE if k in teks_lower]
    
    if pred == 1:
        if kata_hate_ketemu:
            kata_str = ', '.join([f'"{k}"' for k in kata_hate_ketemu[:3]])
            alasan = (f"Teks mengandung kata yang terindikasi ujaran kebencian: {kata_str}. "
                      f"Keyakinan Model {prob_hate:.1f}%.")
        else:
            kata_str = ', '.join([f'"{w}"' for w in top_words[:3]])
            alasan = (f"Mendeteksi konteks negatif pada kata {kata_str}. "
                      f"Keyakinan Model {prob_hate:.1f}%.")
    else:
        if kata_nonhate_ketemu:
            kata_str = ', '.join([f'"{k}"' for k in kata_nonhate_ketemu[:3]])
        else:
            kata_str = ', '.join([f'"{w}"' for w in top_words[:3]])
            
        alasan = (f"Teks tidak mengandung ujaran kebencian karena mengandung kata: {kata_str}. "
                  f"Keyakinan Model {prob_nonhate:.1f}%.")
                  
    return alasan

@app.route('/')
def index():
    return render_template('index.html', model=MODEL_INFO)

# MENYESUAIKAN DENGAN NAVIGASI /demo PADA HTML
@app.route('/demo')
def demo():
    return render_template('demo.html')

# MENYESUAIKAN ACTION URL FORM KE /predict
@app.route('/predict', methods=['POST'])
def predict():
    data = request.get_json()
    # Disesuaikan dari 'teks' menjadi 'text' mengikuti objek key JavaScript/HTML
    teks = data.get('text', '').strip()
    
    if not teks or len(teks) < 3:
        return jsonify({'error': 'Teks terlalu pendek'}), 400
        
    bersih = preprocessing(teks)
    if not bersih.strip():
        return jsonify({'error': 'Teks tidak mengandung kata bermakna'}), 400
        
    vec = tfidf.transform([bersih])
    pred = int(svm.predict(vec)[0])
    prob = svm.predict_proba(vec)[0]
    
    conf = round(float(max(prob)) * 100, 2)
    p_hate = round(float(prob[1]) * 100, 2)
    p_safe = round(float(prob[0]) * 100, 2)
    
    feature_names = tfidf.get_feature_names_out()
    vec_dense = vec.toarray().flatten()
    top_idx = np.argsort(vec_dense)[::-1][:5]
    top_words = [feature_names[i] for i in top_idx if vec_dense[i] > 0]
    
    tokens_terbaca = len(bersih.split())
    
    alasan = buat_penjelasan(teks, pred, p_hate, p_safe, top_words)
    
    return jsonify({
        'label': pred,
        'hasil': 'True' if pred == 1 else 'False',
        'confidence': f"{conf}%",
        'prob_hate': p_hate,
        'prob_safe': p_safe,
        'top_words': top_words,
        'alasan': alasan,
        'tokens': tokens_terbaca,
        'slang_count': 1 if any(k in teks.lower() for k in KATA_HATE + KATA_NONHATE) else 0
    })

if __name__ == '__main__':
    app.run(debug=True)