class Game {
    constructor(id, players, joinCode, winner, start, end) {
        this.id = id;
        this.players = players;
        this.joinCode = joinCode;
        this.winner = winner;
        this.start = start;
        this.end = end;
    }
}

module.exports = Game;