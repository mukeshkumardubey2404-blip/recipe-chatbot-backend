export class Conversation {
    constructor(questions = []) {
        this.questions = questions; // e.g. ['cuisine', 'diet', 'servings']
        this.answers = {};          // e.g. { cuisine: 'asian' }
        this.asked = [];    // names of questions already asked
        this.stage = 'questions';
        this.dishOptions = [];
        this.chosenDish = null;
        this.steps = [];
        this.stepIndex = 0;
        this.lastSuccess =null;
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

    setDishOptions(list) {
        if (!this.isComplete()) {
            return false;
        }
        this.dishOptions = list;
        this.stage = 'choose_dish';
        return true;
    }

    chooseDish(index, steps) {
        if (this.stage !== 'choose_dish') {
            return false;
        }
        if (index < 0 || index >= this.dishOptions.length) {
            return false;
        }
        this.chosenDish = this.dishOptions[index];
        this.steps = steps;
        this.stepIndex = 0;
        this.stage = 'cooking';
        return true;
    }

    changeDish() {
        this.stage = 'questions';
        this.dishOptions = [];
        this.chosenDish = null;
        this.steps = [];
        this.stepIndex = 0;
    }

    nextStep() {
        if (this.stage !== 'cooking') {
            return null;
        }
        const step = this.steps[this.stepIndex];
        this.stepIndex += 1;
        if (this.stepIndex >= this.steps.length) {
            this.stage = 'closing';
        }
        return step;
    }

    currentStep() {
        if(this.stage !== 'cooking') {
            return null;
        }
        return this.steps[this.stepIndex];
    }

    finish() {
        if (this.stage !== 'closing') {
            return false;
        }
        this.stage = 'done';
        return true;
    }

    reset() {
        this.answers = {};
        this.asked = [];
        this.stage = 'questions';
        this.dishOptions = [];
        this.chosenDish = null;
        this.steps = [];
        this.stepIndex = 0;
        this.lastSuccess =null;
    }
}