import {makeDocument} from "./analysis.js";
import {sampleDocuments} from "./sample.js";

const files = sampleDocuments.map(([name, type, text], index) =>
    makeDocument("challenge-" + index, name, type, [{page:null, text}], true));

const rounds = [
    {
        title:"Anchor the timeline",
        question:"What is the latest documented time the laptop was still present?",
        options:["5:45 p.m. on 13 August", "6:10 p.m. on 13 August", "8:40 a.m. on 14 August"],
        answer:1,
        explanation:"The inventory register places it at the library at 6:10 p.m. The witness recalled an earlier sighting, and the 8:40 a.m. entry records the empty cabinet.",
        document:0, passage:1, inspect:[0,1]
    },
    {
        title:"Check the camera",
        question:"What can the corridor footage help you verify?",
        options:["Who opened the cabinet", "Whether someone moved through the corridor", "Who last handled the laptop"],
        answer:1,
        explanation:"The camera covers the hallway entrance. It may show corridor movement, but the cabinet is outside the frame.",
        document:2, passage:1, inspect:[2]
    },
    {
        title:"Question the timestamp",
        question:"An event reads 6:24 p.m. on the video. If the reported clock offset is accurate, what time should you check?",
        options:["6:17 p.m.", "6:24 p.m.", "6:31 p.m."],
        answer:0,
        explanation:"The technician reported that the overlay appeared seven minutes fast. Subtract seven minutes to get 6:17 p.m., then verify against the corrected recording.",
        document:2, passage:2, inspect:[2]
    }
];

function node(tag, text, className) {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (className) element.className = className;
    return element;
}

function button(text, style, onClick) {
    const control = node("button",text,style);
    control.type = "button";
    control.addEventListener("click", onClick);
    return control;
}

export function mountChallenge(root, openFile) {
    let answers = [];
    let complete = false;

    function sourceButton(round) {
        const file = files[round.document];
        const passage = file.passages[round.passage];
        return button(`${file.name} · passage ${passage.index}`, "source-link", () => openFile(file, passage.id));
    }

    function render(moveFocus = false) {
        const index = answers.length;
        const body = node("div", undefined, "round-body");
        const route = node("ol", undefined, "clue-route");
        route.setAttribute("aria-label","Challenge progress");
        rounds.forEach((round, step) => {
            const item = node("li", round.title);
            if (step < index) item.classList.add("done");
            if (!complete && step === index) item.setAttribute("aria-current","step");
            route.append(item);
        });
        root.replaceChildren(route,body);
        if (complete) {
            const score = answers.filter((answer, step) => answer === rounds[step].answer).length;
            const title = node("h3", `Case review complete · ${score} of ${rounds.length} supported`);
            title.tabIndex = -1;
            body.append(title,node("p","Your evidence trail", "round-label"));
            const recap = node("ol",undefined,"recap");
            rounds.forEach((round, step) => {
                const item = node("li");
                item.append(node("strong", round.title + (answers[step] === round.answer ? " · Supported" : " · Revisit")),
                    node("p",round.explanation),sourceButton(round));
                recap.append(item);
            });
            body.append(recap);
            const actions = node("div",undefined,"round-actions");
            const workspace = node("a","Try AI evidence search","outline");
            workspace.href = "#workspace";
            workspace.addEventListener("click", () => {
                const search = document.querySelector('[data-view="search"]');
                search?.click();
                search?.focus({preventScroll:true});
            });
            actions.append(button("Play again","solid", () => {
                answers = [];
                complete = false;
                render(true);
            }),workspace);
            body.append(actions);
            if (moveFocus) title.focus();
            return;
        }

        const round = rounds[index];
        body.append(node("p",`Clue ${index + 1} of ${rounds.length}`, "round-label"));
        const question = node("h3",round.question);
        question.id = "roundQuestion";
        question.tabIndex = -1;
        body.append(question);
        const sources = node("div", undefined, "clue-files");
        sources.append(node("span","Read the source"));
        round.inspect.forEach(id => sources.append(button(files[id].name,"clue-file",() => openFile(files[id]))));
        body.append(sources);
        const options = node("div",undefined,"choice-list");
        options.setAttribute("role","group");
        options.setAttribute("aria-labelledby",question.id);
        const feedback = node("div",undefined,"clue-feedback");
        const result = node("p");
        result.setAttribute("role","status");
        feedback.append(result);
        round.options.forEach((option, choice) => {
            const control = button(option,"clue-choice", () => {
                if (answers.length !== index) return;
                answers.push(choice);
                const correct = choice === round.answer;
                control.classList.add(correct ? "correct" : "incorrect");
                [...options.children].forEach((item, position) => {
                    item.disabled = true;
                    if (position === round.answer) item.classList.add("correct");
                });
                result.textContent = (correct ? "Supported. " : "Take another look. ") + round.explanation;
                const next = button(index === rounds.length - 1 ? "See case recap" : "Next clue","solid",() => {
                    complete = answers.length === rounds.length;
                    render(true);
                });
                const actions = node("div",undefined,"round-actions");
                actions.append(sourceButton(round),next);
                feedback.append(actions);
                next.focus({preventScroll:true});
            });
            control.prepend(node("span",String.fromCharCode(65 + choice),"choice-letter"));
            options.append(control);
        });
        body.append(options,feedback);
        if (moveFocus) question.focus();
    }

    render();
}
