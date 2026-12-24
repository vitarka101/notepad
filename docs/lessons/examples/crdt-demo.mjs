import * as Y from 'yjs'

// Alice and Bob both start with "cat", edit at the same moment, then exchange updates.
function demo(name, aliceEdit, bobEdit) {
  const alice = new Y.Doc()
  const bob = new Y.Doc()
  alice.getText('note').insert(0, 'cat')
  Y.applyUpdate(bob, Y.encodeStateAsUpdate(alice))

  aliceEdit(alice.getText('note'))
  bobEdit(bob.getText('note'))
  const typed = `${alice.getText('note')} | ${bob.getText('note')}`

  const fromAlice = Y.encodeStateAsUpdate(alice)
  const fromBob = Y.encodeStateAsUpdate(bob)
  Y.applyUpdate(alice, fromBob)
  Y.applyUpdate(bob, fromAlice)
  console.log(
    `${name}  typed: ${typed}  →  synced: ${alice.getText('note')} | ${bob.getText('note')}`,
  )
}

demo(
  'different spots',
  (text) => text.insert(3, 's'),
  (text) => text.insert(1, 'h'),
)
demo(
  'same spot      ',
  (text) => text.insert(1, 'x'),
  (text) => text.insert(1, 'y'),
)
demo(
  'delete + insert',
  (text) => text.delete(1, 1),
  (text) => text.insert(2, 'r'),
)
