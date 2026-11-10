export async function handleTurn(conversation, userText, detectIntent) {
    const missing = conversation.questions.filter((name) => conversation.answers[name] === undefined); // questions that have no answer yet
    const state = { answers: conversation.answers, missing, stage: conversation.stage };

    if (conversation.stage === 'cooking') {
        state.step = conversation.currentStep();
    }

    const result = await detectIntent(userText, state); // call the AI intent detector

    // if the AI couldn't understand the user's input, return early
    if (!result.understood) {
        return { reply: result.reply, understood: false, complete: false, progressed: false, stage: conversation.stage };
    }

    // Count answers and record state/step index before processing this turn
    const before = Object.keys(conversation.answers).length;
    const stageBefore = conversation.stage;
    const stepBefore = conversation.stepIndex;

    // Loop over detected slots and save each answer into the conversation
    for (const name in result.slots) {
        conversation.setAnswer(name, result.slots[name]);
    }

    // the AI picked a dish: give the dish and its steps to the stage tracker
    if (result.slots?.dish && result.steps && !result.steps.every((s) => s.instruction)) {
        return { reply: "Sorry, that recipe came out wrong. Say yes and I'll try again.", understood: true, complete: true, progressed: false, stage: conversation.stage };
    }

    if (result.intent === 'change_dish' && conversation.stage === 'cooking') {
        conversation.changeDish();
    } else if (result.slots?.dish && result.steps && conversation.stage !== 'cooking' && conversation.isComplete()) {
        conversation.setDishOptions([result.slots.dish]);
        conversation.chooseDish(0, result.steps);
    } else if (conversation.stage === 'cooking' && result.intent !== 'question') {
        conversation.nextStep();
    } else if (conversation.stage === 'closing' && result.intent !== 'question') {
        conversation.finish();
    }

    // Determine if progress was made across answers, stage transitions, or cooking steps
    const progressed =
        Object.keys(conversation.answers).length > before ||
        conversation.stage !== stageBefore ||
        conversation.stepIndex !== stepBefore;

    conversation.lastSuccess = { text: userText, at: new Date().toISOString() };

    // Check for the next unanswered question and mark it as asked
    const nextQ = conversation.nextQuestion();
    if (nextQ) {
        conversation.markAsked(nextQ);
    }

    const step = progressed && conversation.currentStep();
    const reply = step
        ? `${result.reply} Step ${conversation.stepIndex + 1}/${conversation.steps.length}: ${step.instruction} ${step.question}`
        : result.reply;

    return {
        reply,
        understood: true,
        progressed,
        complete: conversation.isComplete(),
        stage: conversation.stage
    };
}