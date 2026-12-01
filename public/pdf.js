const PDF_RUNTIME = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build";
const MAX_PAGES = 65;

export async function readPdf(file) {
    const pdfjs = await import(`${PDF_RUNTIME}/pdf.min.mjs`);
    pdfjs.GlobalWorkerOptions.workerSrc = `${PDF_RUNTIME}/pdf.worker.min.mjs`;
    const task = pdfjs.getDocument({data:await file.arrayBuffer(), isEvalSupported:false, useSystemFonts:false});
    try {
        const pdf = await task.promise;
        if (pdf.numPages > MAX_PAGES) throw new Error(`PDF is over the ${MAX_PAGES}-page limit.`);
        const pages = [];
        let emptyPages = 0;
        for (let page = 1; page <= pdf.numPages; page++) {
            const pdfPage = await pdf.getPage(page);
            const {items} = await pdfPage.getTextContent();
            const text = items.map(item => item.str === undefined ? "" : item.str + (item.hasEOL ? "\n" : " ")).join("").trim();
            if (text) pages.push({page, text});
            else emptyPages++;
            pdfPage.cleanup();
        }
        if (!pages.length) throw new Error("No selectable text. Use a text-based PDF or paste OCR text.");
        return {pages, emptyPages};
    } finally {
        await task.destroy();
    }
}
