export async function handleTurn(conversation, userText, detectIntent) {
    const missing = conversation.questions.filter((name) => conversation.answers[name] ===undefined); // questions that have no answer yet
    const state = {answers : conversation.answers, missing};

    const result = await detectIntent(userText, state); //call the AI intent detector


    //if the AI couldn't understand the user's  input, return early
    if (!result.understood) {
        return { reply: result.reply, understood:false, complete : false };
    }

    //Loop over detected slots and save each answer into the conversation
    for(const name in result.slots){
        conversation.setAnswer(name, result.slots[name]);
    }

    //Check for the next unanswered questions and marked it as asked
    const nextQ =conversation.nextQuestion();
    if (nextQ) {
        conversation.markAsked(nextQ);
    }

    return {
        reply: result.reply,
        understood:true,
        complete : conversation.isComplete()
    };
}