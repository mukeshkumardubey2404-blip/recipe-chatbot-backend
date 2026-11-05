export async function handleTurn(conversation, userText, detectIntent) {
    const missing = conversation.questions.filter((name) => conversation.answers[name] === undefined); // questions that have no answer yet
    const state = { answers: conversation.answers, missing };

    const result = await detectIntent(userText, state); // call the AI intent detector

    // if the AI couldn't understand the user's input, return early
    if (!result.understood) {
        return { reply: result.reply, understood: false, complete: false, progressed: false };
    }

    // Count answers before processing new slots
    const before = Object.keys(conversation.answers).length;

    // Loop over detected slots and save each answer into the conversation
    for (const name in result.slots) {
        conversation.setAnswer(name, result.slots[name]);
    }

    // Determine if progress was made and set the timestamp for last successful turn
    const progressed = Object.keys(conversation.answers).length > before;
    conversation.lastSuccess = { text: userText, at: new Date().toISOString() };

    // Check for the next unanswered question and mark it as asked
    const nextQ = conversation.nextQuestion();
    if (nextQ) {
        conversation.markAsked(nextQ);
    }

    return {
        reply: result.reply,
        understood: true,
        progressed,
        complete: conversation.isComplete()
    };
}