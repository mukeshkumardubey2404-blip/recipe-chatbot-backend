import {randomUUID} from 'node:crypto';

export class SessionStore {
    constructor() {
        this.sessions =new Map();
    }

    create() {
        const id = randomUUID();
        this.sessions.set(id, []);
        return id;
    }

    addMessage(id, sender, text, metadata = {}){
        const messages = this.sessions.get(id);
        if(!messages){
            throw new Error('Unknown session');
        }

        const message = {
            sender,
            text,
            timestamp: new Date().toISOString(),
            ...(sender === 'bot' && metadata.recipe ? { recipe: metadata.recipe } : {}),
            ...(sender === 'bot' && metadata.notice ? { notice: metadata.notice } : {}),
        };

        messages.push(message);
        return message;
    }

    getMessages(id){
        return this.sessions.get(id) || [];
    }

    reset(id){
        if(this.sessions.has(id)){
            this.sessions.set(id, []);
        }
    }

    delete(id){
        this.sessions.delete(id);
    }
}
