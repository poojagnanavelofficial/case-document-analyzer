import {citation, cuesFor, keywordSearch, makeDocument, timelineFor} from "./analysis.js";
import {sampleDocuments} from "./sample.js";
import {readPdf} from "./pdf.js";
import {mountChallenge} from "./challenge.js";

const byId = id => document.getElementById(id);
const tabs = [...document.querySelectorAll("[data-view]")];
const defaultSearchStatus = "The first AI search downloads the model. Search and indexing run in your browser.";
const fileLimit = 10;
const totalTextLimit = 200000;
const documentTextLimit = 100000;
const dateFormat = new Intl.DateTimeFormat("en-IN", {dateStyle:"medium", timeZone:"UTC"});
let documents = [];
let passages = [];
let dated = [];
let cues = [];
let docId = 0;
let version = 0;
let requestId = 0;
let pendingSearch;
let worker;
let replacement;
let fileBusy = false;

function node(tag, text, className) {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (className) element.className = className;
    return element;
}

function button(label, className, action) {
    const control = node("button", label, className);
    control.type = "button";
    control.addEventListener("click", action);
    return control;
}

function labelDate(value) {
    return dateFormat.format(new Date(value + "T00:00:00Z"));
}

function openSource(documentId, passageId) {
    const source = documents.find(item => item.id === documentId);
    if (source) showSource(source, passageId);
}

function showSource(source, passageId) {
    const chosen = source.passages.find(item => item.id === passageId);
    byId("sourceTitle").textContent = source.name;
    byId("sourceLabel").textContent = chosen ? citation(chosen) : source.type;
    const body = byId("sourceBody");
    let target;
    body.replaceChildren(...source.passages.map(passage => {
        const article = node("article");
        article.append(
            node("p", passage.page ? `Page ${passage.page} · excerpt ${passage.index}` : `Passage ${passage.index}`, "date"),
            node("p", passage.body, "excerpt")
        );
        if (passage.id === passageId) {
            article.classList.add("selected");
            target = article;
        }
        return article;
    }));
    const dialog = byId("sourceDialog");
    dialog.showModal();
    dialog.scrollTop = 0;
    target?.scrollIntoView({block:"nearest"});
}

function entry(passage, label) {
    const article = node("article", undefined, "entry");
    const top = node("div", undefined, "entry-top");
    const indicator = node("span", label, "date");
    const source = button(citation(passage), "source-link", () => openSource(passage.documentId, passage.id));
    source.setAttribute("aria-label", "Open source: " + citation(passage));
    top.append(indicator, source);
    article.append(top,node("p", passage.body, "excerpt"));
    return article;
}

function changeView(view) {
    tabs.forEach(tab => {
        const active = tab.dataset.view === view;
        tab.setAttribute("aria-pressed", String(active));
        byId(tab.dataset.view).hidden = !active;
    });
}

function stopSearch() {
    clearTimeout(pendingSearch?.timer);
    pendingSearch = undefined;
    worker?.terminate();
    worker = undefined;
    byId("searchForm").querySelector("button[type=submit]").disabled = !passages.length;
}

function renderDocuments() {
    const onlySample = documents.length > 0 && documents.every(document => document.sample);
    byId("caseTitle").textContent = onlySample ? "Missing library laptop" : "Case review";
    const prefix = onlySample ? "Fictional Chennai case · " : documents.some(document => document.sample) ? "Includes fictional sample files · " : "";
    byId("caseLabel").textContent = prefix + `${documents.length} ${documents.length === 1 ? "document" : "documents"}`;
    byId("docCount").textContent = documents.length;
    byId("docList").replaceChildren(...documents.map(document => {
        const row = node("div", undefined, "doc-row");
        const view = button(document.name, "doc-open", () => openSource(document.id));
        view.append(node("span", document.type));
        const remove = button("×", "remove", () => {
            documents = documents.filter(item => item.id !== document.id);
            refresh();
            byId(document.sample ? "sample" : "upload").focus();
        });
        remove.setAttribute("aria-label", "Remove " + document.name);
        remove.disabled = fileBusy;
        row.append(view,remove);
        return row;
    }));
    byId("clear").disabled = fileBusy || !documents.length;
    byId("sample").disabled = fileBusy;
    byId("suggestions").hidden = !onlySample;
}

function refresh() {
    version++;
    passages = documents.flatMap(document => document.passages);
    dated = timelineFor(passages);
    cues = cuesFor(passages);
    stopSearch();
    renderDocuments();
    byId("timelineList").replaceChildren(...(dated.length ?
        dated.map(({date,passage}) => entry(passage, labelDate(date))) :
        [node("p", passages.length ? "No explicit dates were detected in the loaded text." : "Add a document to build a timeline.", "empty")]));
    byId("reviewList").replaceChildren(...(cues.length ?
        cues.map(({passage,cues}) => entry(passage, cues.join(" · "))) :
        [node("p", passages.length ? "No matching review phrases were found." : "Add a document to identify review phrases.", "empty")]));
    byId("results").replaceChildren();
    byId("searchStatus").textContent = passages.length ? defaultSearchStatus : "Add a document to search its passages.";
    byId("export").disabled = !passages.length;
}

function loadSamples() {
    documents = sampleDocuments.map(([name,type,text]) =>
        makeDocument(++docId,name,type,[{page:null,text}],true));
    byId("query").value = "";
    byId("fileStatus").textContent = "";
    changeView("timeline");
    refresh();
}

function clearWorkspace() {
    documents = [];
    byId("query").value = "";
    byId("fileStatus").textContent = "";
    changeView("timeline");
    refresh();
    byId("upload").focus();
}

function confirmReplace(title,message,action) {
    const dialog = byId("replaceDialog");
    byId("replaceTitle").textContent = title;
    byId("replaceText").textContent = message;
    replacement = action;
    dialog.returnValue = "cancel";
    dialog.showModal();
}

byId("replaceDialog").addEventListener("close", event => {
    if (event.target.returnValue === "confirm") replacement?.();
    replacement = undefined;
});
byId("sample").addEventListener("click", () => {
    if (documents.some(document => !document.sample)) {
        confirmReplace("Reload fictional case?", "The sample will replace the documents in this workspace.", loadSamples);
    } else {
        loadSamples();
    }
});
byId("clear").addEventListener("click", () =>
    confirmReplace("Clear workspace?", "This removes the loaded documents and current results.", clearWorkspace));
document.querySelectorAll("[data-close]").forEach(control =>
    control.addEventListener("click", () => byId(control.dataset.close).close()));
tabs.forEach(tab => tab.addEventListener("click", () => changeView(tab.dataset.view)));

function addDocument(name,type,pages) {
    if (documents.length >= fileLimit) throw new Error(`Up to ${fileLimit} documents can be open at once.`);
    const size = pages.reduce((sum,page) => sum + page.text.length, 0);
    const current = documents.flatMap(document => document.passages).reduce((sum,passage) => sum + passage.body.length, 0);
    if (size > documentTextLimit) throw new Error("The extracted text exceeds 100,000 characters.");
    if (size + current > totalTextLimit) throw new Error("Workspace text limit reached. Remove a document and try again.");
    const document = makeDocument(++docId,name,type,pages);
    if (!document.passages.length) throw new Error("The document contains no readable text.");
    documents.push(document);
}

byId("paste").addEventListener("click", () => byId("pasteDialog").showModal());
byId("pasteForm").addEventListener("submit", event => {
    event.preventDefault();
    const name = byId("pasteName").value.trim();
    const text = byId("pasteText").value.trim();
    if (!name || !text) {
        byId(name ? "pasteText" : "pasteName").focus();
        return;
    }
    try {
        addDocument(name,"Pasted text",[{page:null,text}]);
        event.target.reset();
        byId("pasteDialog").close();
        refresh();
        byId("fileStatus").textContent = `Added ${name}.`;
    } catch (error) {
        byId("pasteDialog").close();
        byId("fileStatus").textContent = error.message;
    }
});

byId("upload").addEventListener("click", () => byId("file").click());
byId("file").addEventListener("change", async event => {
    const files = [...event.target.files];
    event.target.value = "";
    if (!files.length) return;
    fileBusy = true;
    byId("upload").disabled = true;
    byId("paste").disabled = true;
    renderDocuments();
    let added = 0;
    const messages = [];
    try {
        for (const file of files) {
            byId("fileStatus").textContent = `Reading ${file.name}…`;
            try {
                if (documents.length >= fileLimit) throw new Error(`Workspace limit of ${fileLimit} documents reached.`);
                if (file.size > 12 * 1024 * 1024) throw new Error("File exceeds 12 MB.");
                if (/\.pdf$/i.test(file.name)) {
                    let result;
                    try {
                        result = await readPdf(file);
                    } catch (error) {
                        if (error.name === "PasswordException") throw new Error("This PDF is password protected.");
                        if (error.name === "TypeError") throw new Error("The PDF reader could not load. Try again or paste the text.");
                        throw error;
                    }
                    addDocument(file.name,"PDF",result.pages);
                    if (result.emptyPages) messages.push(`${file.name}: ${result.emptyPages} page(s) had no selectable text.`);
                } else if (/\.(txt|md)$/i.test(file.name)) {
                    addDocument(file.name,"Text file",[{page:null,text:await file.text()}]);
                } else {
                    throw new Error("Supported formats are PDF, TXT and Markdown.");
                }
                added++;
            } catch (error) {
                messages.push(`${file.name}: ${error.message ?? "Could not read the file."}`);
            }
        }
    } finally {
        fileBusy = false;
        byId("upload").disabled = false;
        byId("paste").disabled = false;
        refresh();
        byId("fileStatus").textContent = [added ? `Added ${added} ${added === 1 ? "document" : "documents"}.` : "", ...messages].filter(Boolean).join(" ");
    }
});

function showResults(results, method) {
    byId("results").replaceChildren(...(results.length ?
        results.map(({passage}) => entry(passage, method)) :
        [node("p","No matching passages found. Try another question or search method.", "empty")]));
    byId("searchStatus").textContent = results.length ? `${results.length} matching ${results.length === 1 ? "passage" : "passages"} · ${method}` : "";
}

function searchFallback() {
    const query = pendingSearch?.query;
    stopSearch();
    if (!query) return;
    const results = keywordSearch(query,passages);
    showResults(results,"Keyword search");
    byId("searchStatus").textContent = "The AI model could not load or complete. Showing keyword results.";
}

function search(query) {
    if (!query || !passages.length) return;
    const mode = byId("searchForm").elements.mode.value;
    if (pendingSearch) stopSearch();
    if (mode === "keyword") {
        showResults(keywordSearch(query,passages),"Keyword search");
        return;
    }
    const request = ++requestId;
    byId("results").replaceChildren();
    byId("searchStatus").textContent = "Preparing the on-device AI model…";
    const submit = byId("searchForm").querySelector("button[type=submit]");
    submit.disabled = true;
    pendingSearch = {request,query,timer:setTimeout(searchFallback,110000)};
    try {
        if (!worker) {
            worker = new Worker(new URL("./search-worker.js", import.meta.url), {type:"module"});
            worker.addEventListener("message", ({data}) => {
                if (pendingSearch?.request !== data.request) return;
                if (data.progress) {
                    byId("searchStatus").textContent = data.progress;
                    return;
                }
                if (data.error) {
                    searchFallback();
                    return;
                }
                clearTimeout(pendingSearch.timer);
                pendingSearch = undefined;
                submit.disabled = false;
                showResults(data.ranked.map(item => ({passage:passages[item.position]})), "AI meaning search");
            });
            worker.addEventListener("error", searchFallback);
        }
        worker.postMessage({request,version,query,passages:passages.map(passage => passage.body)});
    } catch {
        searchFallback();
    }
}
byId("searchForm").addEventListener("submit", event => {
    event.preventDefault();
    search(byId("query").value.trim());
});
byId("suggestions").querySelectorAll("button").forEach(control =>
    control.addEventListener("click", () => {
        byId("query").value = control.textContent;
        search(control.textContent);
    }));

byId("export").addEventListener("click", () => {
    const text = [
        "# Case review notes",
        documents.some(document => document.sample) ? "Includes fictional sample material." : "",
        "## Sources", ...documents.map(document => `- ${document.name} (${document.type})`),
        "## Dated passages",
        ...(dated.length ? dated.map(({date,passage}) => `### ${date} · ${citation(passage)}\n\n${passage.body}`) : ["No explicit dates detected."]),
        "## Review cues",
        ...(cues.length ? cues.map(({passage,cues}) => `### ${cues.join(" / ")} · ${citation(passage)}\n\n${passage.body}`) : ["No review phrases detected."])
    ].filter(Boolean).join("\n\n") + "\n";
    const url = URL.createObjectURL(new Blob([text],{type:"text/markdown;charset=utf-8"}));
    const link = node("a");
    link.href = url;
    link.download = "case-review-notes.md";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
});

loadSamples();
mountChallenge(byId("challengeGame"), showSource);
