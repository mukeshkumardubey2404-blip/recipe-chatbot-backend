export class Conversation {
    constructor(questions = []) {
        this.questions = questions; // e.g. ['cuisine', 'diet', 'servings']
        this.answers = {};          // e.g. { cuisine: 'asian' }
        this.asked = [];            // names of questions already asked
    }

    setAnswer(name, value) {
        if (!this.questions.includes(name)) {
            return false;
        }
        this.answers[name] = value;
        return true;
    }

    markAsked(name) {
        if (this.questions.includes(name) && !this.asked.includes(name)) {
            this.asked.push(name);
        }
    }

    wasAsked(name) {
        return this.asked.includes(name);
    }

    nextQuestion() {
        for (const name of this.questions) {
            if (this.answers[name] === undefined) {
                return name;
            }
        }
        return null;
    }

    isComplete() {
        return this.nextQuestion() === null;
    }

    progress() {
        return {
            answered: Object.keys(this.answers).length,
            total: this.questions.length
        };
    }

    reset() {
        this.answers = {};
        this.asked = [];
    }
}