export function buildResult(conversation){
    if(!conversation.isComplete()){
        return {complete: false};
    }

    const lines = [];

    for (const name of conversation.questions) {
        lines.push(`${name}: ${conversation.answers[name]}`);
    }

    return {
        complete: true,
        answers: conversation.answers,
        summary : lines.join('\n'),
    };
}