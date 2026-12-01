const MODEL = "Xenova/all-MiniLM-L6-v2";
const RUNTIME = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2/dist/transformers.min.js";
let modelPromise;
let index = {version:null, vectors:[]};

function loadModel() {
    if (!modelPromise) {
        modelPromise = import(RUNTIME).then(({env, pipeline}) => {
            env.allowLocalModels = false;
            env.backends.onnx.wasm.numThreads = 1;
            return pipeline("feature-extraction", MODEL, {device:"wasm", dtype:"q8"});
        });
    }
    return modelPromise;
}

function similarity(left, right) {
    let value = 0;
    for (let i = 0; i < left.length; i++) value += left[i] * right[i];
    return value;
}

self.onmessage = async ({data:{request, version, passages, query}}) => {
    try {
        self.postMessage({request, progress:"Preparing the on-device AI model…"});
        const model = await loadModel();
        const options = {pooling:"mean", normalize:true, truncation:true};
        if (index.version !== version) {
            const vectors = [];
            for (let start = 0; start < passages.length; start += 12) {
                const end = Math.min(passages.length, start + 12);
                self.postMessage({request, progress:`Indexing passages ${end} of ${passages.length}…`});
                const batch = await model(passages.slice(start, end), options);
                vectors.push(...batch.tolist());
            }
            index = {version, vectors};
        }
        const question = (await model([query], options)).tolist()[0];
        const ranked = index.vectors.map((vector, position) => ({position, score:similarity(vector, question)}))
            .filter(item => item.score >= .22)
            .sort((a,b) => b.score - a.score)
            .slice(0, 6);
        self.postMessage({request, ranked});
    } catch {
        self.postMessage({request, error:true});
    }
};
