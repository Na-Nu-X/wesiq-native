const NUMBERS_CHAR_CODES:number[] = fromToNumbers(48, 57) // Defines The Number Character Coded (0 - 9)
const CAPITAL_LETTERS_CHAR_CODES:number[] = fromToNumbers(65, 90) // Defines The Capital Letters Character Codes (A - Z)
const SMALL_LETTERS_CHAR_CODES:number[] = fromToNumbers(97, 122) // Defines The Small Letters Character Codes (a - z)
const CHARACTERS_CHAR_CODES:number[] = fromToNumbers(33, 47).concat(fromToNumbers(58, 64)).concat(fromToNumbers(91, 96)).concat(fromToNumbers(123, 126)) // Defines The Character Char Codes

// Function For Create An Array From The Selected Range
function fromToNumbers(from:number, to:number):number[] {
    const all_numbers:number[] = [] // Stores All Numbers

    for(let i:number = from; i <= to; i++) {
        all_numbers.push(i) // Pushes A Number To All Numbers
    }

    return all_numbers // Returns An Array Of All Numbers
}

// Function For Generate The Random Key
export function generateKey(
    length:number, 
    numbers:boolean = true, 
    capital_letters:boolean = true, 
    small_letters:boolean = true, 
    characters:boolean = true
):string {
    const all_characters:string[] = [] // Stores All Characters

    // Selects Characters
    if(numbers) {
        NUMBERS_CHAR_CODES.forEach(function(one_code:number) {
            all_characters.push(String.fromCharCode(one_code)) // Pushes The Character To All Characters
        })
    }

    if(capital_letters) {
        CAPITAL_LETTERS_CHAR_CODES.forEach(function(one_code:number) {
            all_characters.push(String.fromCharCode(one_code)) // Pushes The Character To All Characters
        })
    }

    if(small_letters) {
        SMALL_LETTERS_CHAR_CODES.forEach(function(one_code:number) {
            all_characters.push(String.fromCharCode(one_code)) // Pushes The Character To All Characters
        })
    }

    if(characters) {
        CHARACTERS_CHAR_CODES.forEach(function(one_code:number) {
            all_characters.push(String.fromCharCode(one_code)) // Pushes The Character To All Characters
        })
    }

    const generated_key:string[] = [] // Stores The Generated Key

    for(let i:number = 0; i < length; i++) {
        const all_characters_index:number = Math.floor(Math.random() * all_characters.length - 1) + 1 // Generates Random Index From Array Of All Characters

        if(all_characters[all_characters_index]) generated_key.push(all_characters[all_characters_index]) // Pushes The Character To The Generated Key
    }

    return generated_key.join("") // Returns The Generated Key
}