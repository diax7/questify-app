# Which change files a place holds without a gap, for the keeper (`look_at`). First the listing of one folder of the place, then the keeper's
# marks, "<time> <file>". `wanted` is the file that follows the last one seen there, `sent` the last one PostgreSQL has let go of.
# Prints three words: the file that is wanted now; the time up to which nothing is missing; and that file again when it will never come
# (PostgreSQL let go of it, and the place does not have it), or 0.
#
# PostgreSQL numbers its files on: 8 digits for the line of history, 8 that grow by one after 256 files, 8 that run from 0 to FF.
# The "" makes awk compare them as words: as numbers most of them would be too big.
function number(digits,    at, sum) {
  for (at = 1; at <= length(digits); at++) sum = sum * 16 + index("0123456789ABCDEF", substr(digits, at, 1)) - 1
  return sum
}
function after(file,    high, low) {
  high = number(substr(file, 9, 8))
  low = number(substr(file, 17, 8)) + 1
  if (low == 256) {
    high++
    low = 0
  }
  return substr(file, 1, 8) sprintf("%08X%08X", high, low)
}
function same_line(one, other) { return substr(one, 1, 8) "" == substr(other, 1, 8) "" }

BEGIN { folder = substr(wanted, 1, 16) }
# A change file is "<24 digits>-<sum>.zst"; "<24 digits>.<8 digits>.backup" beside it is only the note a copy left.
!marks && substr($1, 25, 1) == "-" { there[substr($1, 1, 24)] = 1 }
marks { mark[++count] = $1; file[count] = $2 }
END {
  while (wanted in there) wanted = after(wanted)
  for (one = 1; one <= count; one++) if (same_line(file[one], wanted) && file[one] "" < wanted "") held = mark[one]
  # A file of the next folder is not in this listing: whether that one is there is seen at the next look.
  gone = same_line(sent, wanted) && wanted "" <= substr(sent, 1, 24) "" && substr(wanted, 1, 16) "" == folder ""
  print wanted, held + 0, gone ? wanted : 0
}
